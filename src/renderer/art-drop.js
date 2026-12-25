// A picture dropped on Bob's bar or his board becomes the one that "draw this" is about. Any other files that are
// dropped on the bar, or several, are for his file tools, which ask what to do with them (main/parts/toolkit.js).
const channel = document.getElementById('board') ? 'canvas:dropped' : 'island:dropped';
const MOST = 40 << 20;
const files = (e) => [...(e.dataTransfer?.items || [])].some((i) => i.kind === 'file');

addEventListener('dragover', (e) => {
  if (!files(e)) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = 'copy';
});
addEventListener('drop', (e) => {
  if (!files(e)) return;
  e.preventDefault(); // otherwise the page would go to the file
  const all = [...e.dataTransfer.files], file = all.find((f) => /^image\//.test(f.type));
  const paths = channel === 'island:dropped' ? bobApi.paths?.(all) || [] : [], alone = all.length === 1 && !!file;
  if (paths.length) bobApi.send('island:files', { paths, alone });
  if (paths.length && !alone) return;
  if (!file || file.size > MOST) return bobApi.send(channel, { name: e.dataTransfer.files[0]?.name || '', image: '' });
  const reader = new FileReader();
  reader.onload = () => bobApi.send(channel, { name: file.name, image: reader.result });
  reader.readAsDataURL(file);
});
