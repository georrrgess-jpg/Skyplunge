# Bob 9.0: the tools on real Windows, from the source and packed

`test/windows-craft.js` starts the real Bob in the real Electron and says one wish for each of the 13 tools. Only the model is played (`test/craft-wishes.js`). It checks what came: files and their insides, pictures not blank, the folder, the card in the Workshop, programs and copies left over. Documents lies in `OneDrive - Bäckerei & Söhne\Dokumente` under a folder with a space and umlauts, and the clips are named so, too.

It runs in three places:
- `windows.yml`, in the list: from the source, on a PC without any of the programs. They have to be told missing nicely.
- `windows.yml`, in the job for the installer: out of the archive that is installed. The stock Electron loads that `app.asar`, so the installed Bob needs no back door for tests. **This step has not run on GitHub yet**, as that job does not start for a single script.
- `programs.yml`, `only=craft`: packed, with the real Blender, GIMP, ffmpeg, MiKTeX and Jupyter, and his folder for passing things under `C:\Benutzer\Zoë Müller`.
