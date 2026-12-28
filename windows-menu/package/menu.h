// Made by windows-menu/build.js from src/main/right-click/menu.js. Do not change it here.
#pragma once
constexpr wchar_t kClass[] = L"{F1BCC1D1-75F2-482C-AD6D-84B3B43F29DD}";
constexpr int kMost = 4;
enum Kind { Kind_picture, Kind_pdf, Kind_document, Kind_text, Kind_sheet, Kind_packed, Kind_folder, Kind_other, Kind_mixed };
struct Ending { const wchar_t* ext; Kind kind; };
constexpr Ending kEndings[] = {
  { L".png", Kind_picture }, { L".jpg", Kind_picture }, { L".jpeg", Kind_picture }, { L".jfif", Kind_picture }, { L".webp", Kind_picture }, { L".heic", Kind_picture }, { L".heif", Kind_picture }, { L".bmp", Kind_picture }, { L".tif", Kind_picture }, { L".tiff", Kind_picture }, { L".avif", Kind_picture }, { L".gif", Kind_picture },
  { L".pdf", Kind_pdf },
  { L".doc", Kind_document }, { L".docx", Kind_document }, { L".docm", Kind_document }, { L".rtf", Kind_document }, { L".odt", Kind_document }, { L".ppt", Kind_document }, { L".pptx", Kind_document }, { L".pps", Kind_document }, { L".ppsx", Kind_document },
  { L".txt", Kind_text }, { L".md", Kind_text }, { L".markdown", Kind_text },
  { L".xlsx", Kind_sheet }, { L".xlsm", Kind_sheet }, { L".csv", Kind_sheet }, { L".tsv", Kind_sheet },
  { L".zip", Kind_packed }, { L".rar", Kind_packed }, { L".7z", Kind_packed }, { L".tar", Kind_packed }, { L".gz", Kind_packed }, { L".tgz", Kind_packed },
};
struct Deed { const wchar_t* id; const wchar_t* one; const wchar_t* many; unsigned least; unsigned most; };
constexpr Deed kDeeds[] = {
  { L"name", L"Name it after what\u2019s in it", L"Name them after what\u2019s in them", 1, 30 },
  { L"sum", L"Sum it up", L"Sum them up", 1, 10 },
  { L"smaller", L"Make it smaller", L"Make them smaller", 1, UINT_MAX },
  { L"together", L"Put them together", L"Put them together", 2, UINT_MAX },
  { L"pdf", L"Make a PDF", L"Make a PDF of each", 1, UINT_MAX },
  { L"sign", L"Sign it", L"Sign it", 1, 1 },
  { L"tidy", L"Tidy this folder", L"Tidy this folder", 1, 1 },
  { L"zip", L"Zip it", L"Zip them", 1, UINT_MAX },
  { L"unzip", L"Unpack it", L"Unpack them", 1, UINT_MAX },
  { L"else", L"Something else\u2026", L"Something else\u2026", 1, UINT_MAX },
};
constexpr int kSign = 5, kPdf = 4, kElse = 9;
struct Fits { int one[4]; int many[4]; };
constexpr Fits kFits[] = {
  { { 2, 0, 4, -1 }, { 3, 2, 0, -1 } }, // picture
  { { 1, 5, 2, 0 }, { 3, 2, 1, -1 } }, // pdf
  { { 1, 4, 0, -1 }, { 3, 4, 1, -1 } }, // document
  { { 1, 0, 7, -1 }, { 1, 0, 7, -1 } }, // text
  { { 1, 4, 0, -1 }, { 3, 1, 7, -1 } }, // sheet
  { { 8, -1, -1, -1 }, { 8, -1, -1, -1 } }, // packed
  { { 6, 7, -1, -1 }, { 7, -1, -1, -1 } }, // folder
  { { 7, -1, -1, -1 }, { 7, -1, -1, -1 } }, // other
  { { -1, -1, -1, -1 }, { 7, -1, -1, -1 } }, // mixed
};
