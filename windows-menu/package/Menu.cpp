// "Ask Bob" in the short right-click menu of Windows 11. The shell loads this into a process of its own, asks which lines
// there are, and gives back the one that was chosen. What stands there comes from the ending of the names and how many there
// are, out of the table in menu.h; no file is opened, no size and no date is asked for, and Bob is not started for it. The
// chosen files go to BobFiles.exe, which hands them on (../Files.cs).
#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#include <windows.h>
#include <shlobj.h>
#include <shobjidl.h>
#include <shlwapi.h>
#include <climits>
#include <new>
#include "menu.h"

// {F6B37FC4-D3BD-46BB-99F8-407AF96EDDD8}, the same as in AppxManifest.xml
static const CLSID kMenu = { 0xF6B37FC4, 0xD3BD, 0x46BB, { 0x99, 0xF8, 0x40, 0x7A, 0xF9, 0x6E, 0xDD, 0xD8 } };
static long g_alive = 0;
static HMODULE g_self = nullptr;

struct Counted {
  long refs = 1;
  Counted() { InterlockedIncrement(&g_alive); }
  virtual ~Counted() { InterlockedDecrement(&g_alive); }
  ULONG Add() { return static_cast<ULONG>(InterlockedIncrement(&refs)); }
  ULONG Less() {
    const long left = InterlockedDecrement(&refs);
    if (!left) delete this;
    return static_cast<ULONG>(left);
  }
};

static Kind KindOfEnding(const wchar_t* name) {
  const wchar_t* ext = PathFindExtensionW(name);
  for (const Ending& e : kEndings) if (!lstrcmpiW(ext, e.ext)) return e.kind;
  return Kind_other;
}

struct Chosen { Kind kind; unsigned count; bool table; };

/// What was chosen. Of a great many only the first are looked at: the menu must not wait for ten thousand names.
static bool LookNow(IShellItemArray* items, Chosen& out) {
  DWORD n = 0;
  if (!items || FAILED(items->GetCount(&n)) || !n) return false;
  out = { Kind_other, n, false };
  bool first = true, papers = true;
  for (DWORD i = 0; i < n && i < 64; i++) {
    IShellItem* item = nullptr;
    if (FAILED(items->GetItemAt(i, &item))) return false;
    SFGAOF is = 0;
    PWSTR name = nullptr;
    // SFGAO_FOLDER is also set for a zip, which is a file on the disk: SFGAO_STREAM tells them apart. Both are known to Explorer already.
    const HRESULT known = item->GetAttributes(SFGAO_FOLDER | SFGAO_STREAM | SFGAO_FILESYSTEM, &is), called = item->GetDisplayName(SIGDN_PARENTRELATIVEPARSING, &name);
    item->Release();
    if (FAILED(known) || FAILED(called) || !(is & SFGAO_FILESYSTEM)) {
      CoTaskMemFree(name);
      return false;
    }
    const Kind kind = (is & SFGAO_FOLDER) && !(is & SFGAO_STREAM) ? Kind_folder : KindOfEnding(name);
    const wchar_t* ext = PathFindExtensionW(name);
    if (!lstrcmpiW(ext, L".csv") || !lstrcmpiW(ext, L".tsv")) out.table = true;
    CoTaskMemFree(name);
    if (kind != Kind_picture && kind != Kind_pdf) papers = false;
    if (first) out.kind = kind;
    else if (out.kind != kind) out.kind = Kind_mixed;
    first = false;
  }
  if (out.kind == Kind_mixed && papers) out.kind = Kind_pdf; // pictures and PDFs go into one PDF
  return true;
}

/// Each line is asked by itself whether it fits, one right after the other, about the same files. They are looked at once.
static bool Look(IShellItemArray* items, Chosen& out) {
  static thread_local struct { IShellItemArray* of; DWORD count; ULONGLONG at; bool ok; Chosen chosen; } last = {};
  DWORD n = 0;
  if (!items || FAILED(items->GetCount(&n))) return false;
  const ULONGLONG now = GetTickCount64();
  if (last.of != items || last.count != n || now - last.at > 500) {
    last.ok = LookNow(items, last.chosen);
    last.of = items; // only compared, never used
    last.count = n;
    last.at = GetTickCount64();
  }
  out = last.chosen;
  return last.ok;
}

/// The lines for them, at most four; -1 where there is none.
static int Lines(const Chosen& c, bool sign, int out[kMost]) {
  const int* fits = c.count > 1 ? kFits[c.kind].many : kFits[c.kind].one;
  int n = 0;
  for (int i = 0; i < 4 && fits[i] >= 0 && n < kMost - 1; i++) {
    const Deed& d = kDeeds[fits[i]];
    if ((fits[i] == kSign && !sign) || (fits[i] == kPdf && c.table) || c.count < d.least || c.count > d.most) continue;
    out[n++] = fits[i];
  }
  out[n++] = kElse;
  return n;
}

/// Bob writes this down when he can sign PDFs.
static bool CanSign() {
  DWORD on = 0, size = sizeof on;
  return RegGetValueW(HKEY_CURRENT_USER, L"Software\\Skyplunge\\Bob", L"Signs", RRF_RT_REG_DWORD, nullptr, &on, &size) == ERROR_SUCCESS && on;
}
/// The switch in his Settings: with it off he has taken this away.
static bool On() {
  return RegGetValueW(HKEY_CURRENT_USER, L"Software\\Skyplunge\\Bob", L"Inbox", RRF_RT_REG_SZ, nullptr, nullptr, nullptr) == ERROR_SUCCESS;
}

/// Gives the files to BobFiles.exe, all in one call and without a command line.
static HRESULT Hand(const wchar_t* deed, IShellItemArray* items) {
  CLSID helper;
  HRESULT hr = CLSIDFromString(kClass, &helper);
  if (FAILED(hr)) return hr;
  IExecuteCommand* run = nullptr;
  hr = CoCreateInstance(helper, nullptr, CLSCTX_LOCAL_SERVER, IID_PPV_ARGS(&run));
  if (FAILED(hr)) return hr;
  IInitializeCommand* named = nullptr;
  IObjectWithSelection* chosen = nullptr;
  if (SUCCEEDED(hr = run->QueryInterface(IID_PPV_ARGS(&named)))) hr = named->Initialize(deed, nullptr);
  if (SUCCEEDED(hr) && SUCCEEDED(hr = run->QueryInterface(IID_PPV_ARGS(&chosen)))) hr = chosen->SetSelection(items);
  if (SUCCEEDED(hr)) hr = run->Execute();
  if (chosen) chosen->Release();
  if (named) named->Release();
  run->Release();
  return hr;
}

class Line final : public IExplorerCommand, Counted {
 public:
  explicit Line(int which) : which_(which) {}
  IFACEMETHODIMP QueryInterface(REFIID iid, void** out) override {
    if (!out) return E_POINTER;
    *out = iid == __uuidof(IUnknown) || iid == __uuidof(IExplorerCommand) ? static_cast<IExplorerCommand*>(this) : nullptr;
    if (!*out) return E_NOINTERFACE;
    Add();
    return S_OK;
  }
  IFACEMETHODIMP_(ULONG) AddRef() override { return Add(); }
  IFACEMETHODIMP_(ULONG) Release() override { return Less(); }

  IFACEMETHODIMP GetTitle(IShellItemArray* items, PWSTR* out) override {
    if (which_ < 0) return SHStrDupW(L"Ask Bob", out);
    DWORD n = 0;
    if (items) items->GetCount(&n);
    return SHStrDupW(n > 1 ? kDeeds[which_].many : kDeeds[which_].one, out);
  }
  IFACEMETHODIMP GetIcon(IShellItemArray*, PWSTR* out) override {
    *out = nullptr;
    if (which_ >= 0) return E_NOTIMPL;
    // This library lies in resources\windows-menu beside Bob.exe, whose own sign it is.
    wchar_t at[MAX_PATH];
    const DWORD n = GetModuleFileNameW(g_self, at, MAX_PATH);
    if (!n || n >= MAX_PATH) return E_FAIL;
    for (int up = 0; up < 3; up++) PathRemoveFileSpecW(at);
    return PathAppendW(at, L"Bob.exe") ? SHStrDupW(at, out) : E_FAIL;
  }
  IFACEMETHODIMP GetToolTip(IShellItemArray*, PWSTR* out) override { *out = nullptr; return E_NOTIMPL; }
  IFACEMETHODIMP GetCanonicalName(GUID* out) override { *out = GUID_NULL; return S_OK; }
  IFACEMETHODIMP GetState(IShellItemArray* items, BOOL, EXPCMDSTATE* out) override {
    Chosen c;
    *out = which_ < 0 && (!On() || !Look(items, c)) ? ECS_HIDDEN : ECS_ENABLED;
    return S_OK;
  }
  IFACEMETHODIMP Invoke(IShellItemArray* items, IBindCtx*) override { return which_ < 0 ? E_NOTIMPL : Hand(kDeeds[which_].id, items); }
  IFACEMETHODIMP GetFlags(EXPCMDFLAGS* out) override { *out = which_ < 0 ? ECF_HASSUBCOMMANDS : which_ == kElse ? ECF_SEPARATORBEFORE : ECF_DEFAULT; return S_OK; }
  IFACEMETHODIMP EnumSubCommands(IEnumExplorerCommand** out) override;

 private:
  int which_; // -1 is "Ask Bob" itself
};

/// The lines under "Ask Bob". The shell asks for them without saying what was chosen, so each hides itself where it does not fit.
class Fitting final : public IExplorerCommand, Counted {
 public:
  explicit Fitting(int which) : which_(which), line_(new (std::nothrow) Line(which)) {}
  ~Fitting() { if (line_) line_->Release(); }
  IFACEMETHODIMP QueryInterface(REFIID iid, void** out) override {
    if (!out) return E_POINTER;
    *out = iid == __uuidof(IUnknown) || iid == __uuidof(IExplorerCommand) ? static_cast<IExplorerCommand*>(this) : nullptr;
    if (!*out) return E_NOINTERFACE;
    Add();
    return S_OK;
  }
  IFACEMETHODIMP_(ULONG) AddRef() override { return Add(); }
  IFACEMETHODIMP_(ULONG) Release() override { return Less(); }
  IFACEMETHODIMP GetTitle(IShellItemArray* i, PWSTR* o) override { return line_->GetTitle(i, o); }
  IFACEMETHODIMP GetIcon(IShellItemArray* i, PWSTR* o) override { return line_->GetIcon(i, o); }
  IFACEMETHODIMP GetToolTip(IShellItemArray* i, PWSTR* o) override { return line_->GetToolTip(i, o); }
  IFACEMETHODIMP GetCanonicalName(GUID* o) override { return line_->GetCanonicalName(o); }
  IFACEMETHODIMP GetState(IShellItemArray* items, BOOL, EXPCMDSTATE* out) override {
    Chosen c;
    int lines[kMost];
    *out = ECS_HIDDEN;
    if (Look(items, c)) for (int i = Lines(c, CanSign(), lines); i-- > 0;) if (lines[i] == which_) *out = ECS_ENABLED;
    return S_OK;
  }
  IFACEMETHODIMP Invoke(IShellItemArray* i, IBindCtx* b) override { return line_->Invoke(i, b); }
  IFACEMETHODIMP GetFlags(EXPCMDFLAGS* o) override { return line_->GetFlags(o); }
  IFACEMETHODIMP EnumSubCommands(IEnumExplorerCommand** o) override { *o = nullptr; return E_NOTIMPL; }
  bool Sound() const { return line_ != nullptr; }

 private:
  int which_;
  Line* line_;
};

constexpr ULONG kAll = sizeof kDeeds / sizeof kDeeds[0];
class Under final : public IEnumExplorerCommand, Counted {
 public:
  IFACEMETHODIMP QueryInterface(REFIID iid, void** out) override {
    if (!out) return E_POINTER;
    *out = iid == __uuidof(IUnknown) || iid == __uuidof(IEnumExplorerCommand) ? static_cast<IEnumExplorerCommand*>(this) : nullptr;
    if (!*out) return E_NOINTERFACE;
    Add();
    return S_OK;
  }
  IFACEMETHODIMP_(ULONG) AddRef() override { return Add(); }
  IFACEMETHODIMP_(ULONG) Release() override { return Less(); }
  IFACEMETHODIMP Next(ULONG want, IExplorerCommand** out, ULONG* got) override {
    ULONG n = 0;
    for (; n < want && at_ < kAll; at_++) {
      Fitting* f = new (std::nothrow) Fitting(static_cast<int>(at_));
      if (!f || !f->Sound()) {
        if (f) f->Release();
        break;
      }
      out[n++] = f;
    }
    if (got) *got = n;
    return n == want ? S_OK : S_FALSE;
  }
  IFACEMETHODIMP Skip(ULONG n) override { at_ = n > kAll - at_ ? kAll : at_ + n; return at_ < kAll ? S_OK : S_FALSE; }
  IFACEMETHODIMP Reset() override { at_ = 0; return S_OK; }
  IFACEMETHODIMP Clone(IEnumExplorerCommand** out) override { *out = nullptr; return E_NOTIMPL; }

 private:
  ULONG at_ = 0;
};
IFACEMETHODIMP Line::EnumSubCommands(IEnumExplorerCommand** out) {
  *out = which_ < 0 ? new (std::nothrow) Under : nullptr;
  return *out ? S_OK : which_ < 0 ? E_OUTOFMEMORY : E_NOTIMPL;
}

class Factory final : public IClassFactory, Counted {
 public:
  IFACEMETHODIMP QueryInterface(REFIID iid, void** out) override {
    if (!out) return E_POINTER;
    *out = iid == __uuidof(IUnknown) || iid == __uuidof(IClassFactory) ? static_cast<IClassFactory*>(this) : nullptr;
    if (!*out) return E_NOINTERFACE;
    Add();
    return S_OK;
  }
  IFACEMETHODIMP_(ULONG) AddRef() override { return Add(); }
  IFACEMETHODIMP_(ULONG) Release() override { return Less(); }
  IFACEMETHODIMP CreateInstance(IUnknown* outer, REFIID iid, void** out) override {
    *out = nullptr;
    if (outer) return CLASS_E_NOAGGREGATION;
    Line* top = new (std::nothrow) Line(-1);
    if (!top) return E_OUTOFMEMORY;
    const HRESULT hr = top->QueryInterface(iid, out);
    top->Release();
    return hr;
  }
  IFACEMETHODIMP LockServer(BOOL on) override {
    on ? InterlockedIncrement(&g_alive) : InterlockedDecrement(&g_alive);
    return S_OK;
  }
};

STDAPI DllGetClassObject(REFCLSID clsid, REFIID iid, void** out) {
  *out = nullptr;
  if (clsid != kMenu) return CLASS_E_CLASSNOTAVAILABLE;
  Factory* f = new (std::nothrow) Factory;
  if (!f) return E_OUTOFMEMORY;
  const HRESULT hr = f->QueryInterface(iid, out);
  f->Release();
  return hr;
}
STDAPI DllCanUnloadNow() { return g_alive ? S_FALSE : S_OK; }
BOOL APIENTRY DllMain(HMODULE self, DWORD why, LPVOID) {
  if (why == DLL_PROCESS_ATTACH) {
    g_self = self;
    DisableThreadLibraryCalls(self);
  }
  return TRUE;
}
