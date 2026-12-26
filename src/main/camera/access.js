'use strict';
// Only the hidden capture window and the welcome microphone test need audio. A webcam needs a fresh press on Camera.
function mediaAccess(session, { capture, home, camera }) {
  function allowed(wc, permission, details, request, origin) {
    if (!wc || !details?.isMainFrame) return false;
    const reader = wc === capture()?.webContents, own = wc === home()?.webContents;
    const url = reader ? 'bob://app/capture.html' : own ? 'bob://window/home.html' : '';
    if (!url || wc.getURL() !== url || (details.requestingUrl && details.requestingUrl !== url)) return false;
    if ([origin, details.securityOrigin].some((s) => s && s !== url && s.replace(/\/$/, '') !== url.slice(0, url.lastIndexOf('/')))) return false;
    if (permission === 'display-capture') return reader;
    if (permission !== 'media') return false;
    const types = request ? details.mediaTypes : [details.mediaType];
    if (types?.length !== 1) return false;
    return types[0] === 'audio' || (own && types[0] === 'video' && !!camera()?.permits(wc, request));
  }
  session.setPermissionRequestHandler((wc, permission, done, details) => done(allowed(wc, permission, details, true)));
  session.setPermissionCheckHandler((wc, permission, origin, details) => allowed(wc, permission, details, false, origin));
}

module.exports = { mediaAccess };
