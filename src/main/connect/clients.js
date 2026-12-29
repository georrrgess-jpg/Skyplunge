'use strict';
// Desktop registrations belong to this Windows user. Only public application
// IDs can be supplied by the build. Browser destinations never come from a form.
const PUBLIC = require('./clients.json');
const { Trouble } = require('./net');

const PAGES = {
  'client:google': 'https://console.cloud.google.com/auth/clients',
  'client:drive': 'https://console.cloud.google.com/auth/clients',
  'client:microsoft': 'https://entra.microsoft.com/#view/Microsoft_AAD_RegisteredApps/ApplicationsListBlade',
  'permissions:google': 'https://myaccount.google.com/connections',
  'permissions:microsoft': 'https://account.live.com/consent/Manage',
  'permissions:work': 'https://myapplications.microsoft.com/',
};

function registrations(vault) {
  const get = (who) => vault.client(who) || (PUBLIC[who]?.id ? { id: PUBLIC[who].id } : null);
  const picker = (who = 'drive') => {
    if (who !== 'drive') return null;
    const { projectNumber, pickKey } = get(who) || {};
    return projectNumber && pickKey ? { projectNumber, pickKey } : null;
  };
  const set = ({ who, id, secret, projectNumber, pickKey } = {}) => {
    if (typeof who !== 'string' || !Object.hasOwn(PUBLIC, who)) throw new Trouble('That is not a sign-in that I know.');
    const field = (v) => typeof v === 'string' ? v.trim() : '';
    const value = field(id), google = who !== 'microsoft';
    if (value && !(google ? /^[\w-]+\.apps\.googleusercontent\.com$/ : /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i).test(value)) {
      throw new Trouble(google ? 'A Google client ID ends in .apps.googleusercontent.com.' : 'A Microsoft client ID looks like 1a2b3c4d-1111-2222-3333-1a2b3c4d5e6f.');
    }
    if (vault.list(who).length && (!value || (get(who) && value !== get(who).id))) {
      throw new Trouble('Disconnect the accounts using this registration before removing it or changing the client ID.');
    }
    if (!value && id !== undefined) throw new Trouble('Enter the client ID.');
    const client = value ? { id: value } : null;
    if (client && google) {
      const other = who === 'google' ? 'drive' : 'google';
      if (get(other)?.id.toLowerCase() === value.toLowerCase()) throw new Trouble('Use different desktop client IDs for Bob’s assistant and the Google Drive page.');
      client.secret = field(secret);
      const key = field(pickKey), number = field(projectNumber);
      if (who === 'drive' && (key || number)) {
        if (!/^[\w-]{1,300}$/.test(key) || !/^\d{1,24}$/.test(number)) throw new Trouble('Enter both the Picker API key and the numeric Google Cloud project number, or leave both blank.');
        Object.assign(client, { pickKey: key, projectNumber: number });
      }
    }
    if (value.length > 300 || client?.secret?.length > 300) throw new Trouble('That registration is too long. Copy each field separately.');
    vault.setClient(who, client);
  };
  return { get, set, picker };
}

module.exports = { registrations, PAGES };
