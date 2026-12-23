// A picture dropped on Bob's bar or his board becomes the one that "draw this" is about.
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
  const file = [...e.dataTransfer.files].find((f) => /^image\//.test(f.type));
  if (!file || file.size > MOST) return bobApi.send(channel, { name: e.dataTransfer.files[0]?.name || '', image: '' });
  const reader = new FileReader();
  reader.onload = () => bobApi.send(channel, { name: file.name, image: reader.result });
  reader.readAsDataURL(file);
});
