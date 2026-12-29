# Set up Google and Microsoft for Bob on Windows

Use this guide if you own Bob’s app registrations. You can set up either provider independently. For a first test, use accounts with sample data and stop after [testing and removing access](#test-and-remove-access). For a public release, also see [Google review](#google-public-release) and [Microsoft publisher verification](#microsoft-public-release).

**Keep setup on this PC.** Enter registration details only in Bob’s **Connections → Google and Microsoft** section. Windows protects Bob’s saved settings for the current user. Saving them here does not configure another installation, an installer or a public release. Never put credentials, downloaded configuration, tokens or browser return addresses in source code, chat, support tickets or recordings. Enter account credentials only on the provider’s own sign-in page.

For quick access, jump to [Google](#google-setup), [Microsoft](#microsoft-setup), [local setup](#save-the-registration-in-bob) or [timing and costs](#allow-time-and-budget).

## Choose what to offer

Start with the calendar row, the file editor row or both. Each provider calls a permission a *scope*. Enabling an API makes a service available to the app. The account holder still decides whether to grant access.

| What someone asks Bob to do | Google | Microsoft Graph, delegated |
| --- | --- | --- |
| Assistant sign-in and calendar reading | `openid`, `email`, `calendar.calendarlist.readonly`, `calendar.events.readonly` | `offline_access`, `User.Read`, `Calendars.Read` |
| Interactive Drive editor sign-in and chosen files | `openid`, `email`, `drive.file` | — |
| Create, change or delete events | `calendar.events` | `Calendars.ReadWrite` |
| Search names and details across Drive, including unpicked files | `drive.metadata.readonly` | — |
| List mail headers | `gmail.readonly` | `Mail.ReadBasic` |
| Read message bodies | `gmail.readonly` | `Mail.Read` |
| Send mail | `gmail.send` | `Mail.Send` |
| Save or change drafts | `gmail.compose`, which also allows sending | `Mail.ReadWrite` |
| Organize mail, including archiving | `gmail.modify`, which also covers reading, drafts and sending | `Mail.ReadWrite`, with sending separate |

Bob asks for extra access when a task needs it. A fresh Google consent screen may repeat previous permissions or replace a narrower one with a broader one. Google uses offline access to keep the connection working. Microsoft names that permission `offline_access`.

**Before public release**, declare every scope that a user can actually trigger, including narrower scopes requested before an upgrade. Leaving a scope out of a portal does not switch off a feature in Bob. If you plan to launch without a feature, make sure the distributed build cannot request it.

Google treats [calendar event access](https://developers.google.com/identity/protocols/oauth2/production-readiness/sensitive-scope-verification) and [sending Gmail](https://developers.google.com/workspace/gmail/api/auth/scopes) as sensitive. Gmail read, compose and modify are restricted. [Drive file access](https://developers.google.com/workspace/drive/api/guides/api-specific-auth) is non-sensitive, while searching metadata across Drive is **restricted**, even without opening file contents. Start with Picker and chosen files. Check the classifications in **Data Access** before submission.

## Prepare the public pages

You can start a private test while you prepare these pages. Before inviting the public, publish three HTTPS pages on a domain you control. Replace `example.com` throughout with your domain.

1. At `https://example.com/bob`, show Bob’s name, who publishes it, what it does on Windows, what the connections do and how to reach support. Link to both pages below.
2. At `https://example.com/privacy`, explain which data Bob reads or changes, why, what stays on the PC, what can reach another service, retention, deletion, revocation and contact details. Check optional AI features, logs and backups. Describe any transfers and user choices accurately. Check [Google’s verification requirements](https://support.google.com/cloud/answer/13464321?hl=en) and [Workspace data policy](https://developers.google.com/workspace/workspace-api-user-data-developer-policy), including restrictions on transfers and model training.
3. At `https://example.com/terms`, publish the terms for using Bob, with the publisher’s identity and contact details. [Microsoft shows these links during consent](https://learn.microsoft.com/en-us/entra/identity-platform/howto-add-terms-of-service-privacy-statement).
4. In a private browser window, open the home page and follow both links without signing in. Use those exact addresses in both portals.

## Google setup

### Create the pilot and enable services

1. Sign in to [Google Cloud](https://console.cloud.google.com/projectcreate) with the account that will own the project. If you start on the dashboard, click the project name at the top → **New project**.
2. Enter **Bob Pilot**. Select your organization and location if asked, then **Create**. Click the project selector again and choose **Bob Pilot**. On **Cloud overview → Dashboard → Project info**, copy the digits beside **Project number**. Keep the same project selected for every step below. [Project creation guide](https://developers.google.com/workspace/guides/create-project)
3. Open [APIs & Services → Library](https://console.cloud.google.com/apis/library). Search for **Google Calendar API**, select it and click **Enable**. If the page says **Manage**, it is enabled.
4. Return to **Library** and repeat for **Google Drive API**, **Google Picker API**, **Google Docs API** and **Google Sheets API**. Add **Gmail API** only if testing mail. Docs and Sheets can work on chosen files with `drive.file`. Skip broad Drive, Docs and Sheets permissions.

### Tell Google who will sign in

1. Open [Google Auth Platform → Branding](https://console.cloud.google.com/auth/branding). Click **Get started** if prompted. If already configured, review **Branding** and **Audience** directly.
2. Enter **Bob** as the app name, choose a monitored support email and click **Next**. Select **External → Next** for testers with their own Google accounts. **Internal** limits use to your Workspace organization.
3. Under **Contact information**, enter a monitored developer email → **Next**. Review the user data policy. If you agree, check the box → **Continue → Create**.
4. Open **Audience**. Leave publishing status at **Testing**. Under **Test users**, click **Add users**, enter your Google account and each tester’s email, then **Save**. [Google’s consent setup](https://developers.google.com/workspace/guides/configure-oauth-consent)
5. In **Branding → Authorized domains**, click **Add domain**, enter `example.com` without a scheme or path, and supply the three full page URLs under **App domain**. Save. If the pages are still being built, finish this step before review.

[Testing allows up to 100 listed users](https://support.google.com/cloud/answer/15549945?hl=en). Expect a test warning and a new sign-in after seven days, including for offline access with Bob’s scopes. Workspace administrators can still block access.

### Select permissions and create the desktop client

1. Open [Data Access](https://console.cloud.google.com/auth/scopes) → **Add or remove scopes**. Find `openid` and `https://www.googleapis.com/auth/userinfo.email` (Bob requests `email`). Keep them selected if already present.
2. Select these three exact entries. If missing, check the enabled APIs, then use **Manually add scopes → Add to table**.

   ```text
   https://www.googleapis.com/auth/calendar.calendarlist.readonly
   https://www.googleapis.com/auth/calendar.events.readonly
   https://www.googleapis.com/auth/drive.file
   ```

3. For each optional Google feature in the table, add `https://www.googleapis.com/auth/` followed by its scope name. Click **Update → Save**. Check the [saved scope list](https://support.google.com/cloud/answer/15549135?hl=en).
4. Open [Clients](https://console.cloud.google.com/auth/clients) → **Create client → Application type → Desktop app**. Name it **Bob Windows Assistant**. For Bob’s assistant workflow, select **Use this client for an AI-powered agent**. Google [requires separate clients for agent and traditional interactive workflows](https://support.google.com/cloud/answer/15549257?hl=en). Bob keeps different registrations and sign-ins for the assistant and for the file editor.
5. Click **Create**. Copy the **Client ID** ending in `.apps.googleusercontent.com` into Bob’s local Google setup. Keep any downloaded client file private. Bob uses [desktop sign-in with PKCE](https://developers.google.com/identity/protocols/oauth2/native-app). It opens a temporary address at `http://127.0.0.1` with an available port. Leave web origins and web redirect URLs alone.
6. Return to **Clients → Create client → Desktop app**. Name it **Bob Drive Editor**. Leave the AI agent checkbox clear for this interactive editor. Click **Create** and copy this second ID into **Set up Google Drive**. This sign-in requests identity and access to files you choose. It does not need calendar or mail access. Keep the two IDs separate even when testing with one Google account.

### Make a key for the Google file chooser

1. In the same project, open [APIs & Services → Credentials](https://console.cloud.google.com/apis/credentials) → **Create credentials → API key**. Name it **Bob Picker**. If Google first displays the key, click **Edit API key** or open the key by name.
2. Under **Application restrictions**, select **Websites**. Under **Website restrictions**, click **Add**, enter `http://127.0.0.1/*` and click **Done**. Repeat for `https://docs.google.com/*`. The local page uses a random port, so [omit the port](https://docs.cloud.google.com/docs/authentication/api-keys). Google hosts the [Picker frame on docs.google.com](https://developers.google.com/workspace/drive/picker/guides/web-picker).
3. Under **API restrictions**, choose **Restrict key → Select APIs → Google Picker API → OK**. Click **Create** or **Save**. Reopen the key and verify only **Google Picker API** is allowed. Bob makes direct Drive calls with the signed-in account.
4. Copy the key into Bob’s Picker key field. Enter the numeric [project number required by Picker](https://developers.google.com/workspace/drive/picker/reference/picker.pickerbuilder.setappid). Use the [same project for the desktop client and project number](https://developers.google.com/workspace/drive/picker/guides/web-picker-sample), and create the key there too.

## Microsoft setup

### Register once for Outlook.com and Microsoft 365

1. Open the [Microsoft Entra admin center](https://entra.microsoft.com/) with the publisher’s work or school account. Use **Settings → Directories + subscriptions → Switch** if needed. Choose the directory that will own Bob. If you cannot register apps, ask its administrator for app registration rights. [Microsoft’s prerequisites](https://learn.microsoft.com/en-us/entra/identity-platform/quickstart-register-app) include an Azure subscription and an appropriate directory role, such as Application Developer.
2. Click **Entra ID → App registrations → New registration**. Name it **Bob Pilot**.
3. Under **Supported account types**, choose **Any Entra ID Tenant + Personal Microsoft accounts**. The longer label says **Accounts in any organizational directory and personal Microsoft accounts**. This covers Outlook.com and work or school accounts. Leave **Redirect URI** blank for now. Click **Register**.
4. On **Overview**, copy **Application (client) ID**. The **Object ID** and **Directory (tenant) ID** are different values. Bob uses Microsoft’s common sign-in page.
5. Click **Manage → Authentication → Redirect URI configuration → Add Redirect URI**. On older screens click **Add a platform**. Select **Mobile and desktop applications** → **Custom redirect URIs**. Enter exactly `http://localhost` → **Configure**. Click **Save** if shown. Verify the address appears under **Mobile and desktop applications**. [Microsoft’s desktop instructions](https://learn.microsoft.com/en-us/entra/identity-platform/scenario-desktop-app-registration) use this address for the system browser. Microsoft [ignores the random port on localhost](https://learn.microsoft.com/en-us/entra/identity-platform/reply-url).
6. Leave implicit grants and the separate **Allow public client flows** fallback at their defaults. Bob uses interactive authorization code sign-in with PKCE. [The desktop redirect identifies the app as a public client](https://learn.microsoft.com/en-us/troubleshoot/entra/entra-id/app-integration/confidential-client-application-authentication-error-aadsts7000218). Skip **Certificates & secrets**.

### Give Bob delegated permissions

1. Select **Manage → API permissions**. Look for **Microsoft Graph → User.Read** with type **Delegated**. Keep it if present.
2. Click **Add a permission → Microsoft Graph → Delegated permissions**. Search for and check `User.Read` if missing, `offline_access` under OpenID permissions and `Calendars.Read`. Click **Add permissions**.
3. Repeat only for the optional Graph entries in the table. Confirm **Delegated** for each. Skip **Application permissions** and **Grant admin consent** during a personal test. [Manage permissions](https://learn.microsoft.com/en-us/entra/identity-platform/howto-update-permissions) · [Graph permission descriptions](https://learn.microsoft.com/en-us/graph/permissions-reference)
4. Give the pilot installation only to your testers. This multitenant registration has no equivalent of Google’s test-user list. If a workplace [requires admin approval](https://learn.microsoft.com/en-us/entra/identity-platform/permissions-consent-overview), use its request process or give IT the app name, client ID, publisher domain and requested delegated permissions. A personal-account test cannot confirm a workplace will allow Bob.

## Save the registration in Bob

1. On the test PC, open **Bob → Connections → Google and Microsoft**. Choose **Set up Google**, **Set up Google Drive** or **Set up Microsoft**. To change an existing setup, choose **Registration**.
2. For **Google**, enter the assistant desktop client ID. For **Google Drive**, enter the Drive Editor ID, the restricted Picker API key and the numeric project number. Leave optional desktop client secrets blank for the initial PKCE test. If Google requires the desktop client secret, use the one from that exact desktop registration in the local form. You can skip the second registration to test the calendar alone. For **Microsoft**, enter only the application client ID.
3. Save the registration. Click the sign-in button for that provider. In the browser on this PC, choose the test account, read each permission and click **Continue**, **Allow** or **Accept** as prompted. Return to Bob within five minutes. Check the result in **Connections**.
4. To switch from pilot to production, disconnect every account using that registration first. Open **Registration**, enter the new values together, save and sign in again.

## Test and remove access

1. In the provider’s calendar, create a private event today named **Bob test** with no guests. In Bob, check **Access**, click **Test** and ask “What’s on my calendar today?” Confirm the event and account. On a fresh grant, mail and event editing should be absent.
2. Choose **Sign in with Google Drive** separately. In Google Drive, create a test Doc and Sheet. In Bob, click **Google Drive**, select the account → **Choose a file**. Select the Doc in Google Picker → **Select**. Return to Bob → **Read & edit** and check the text. Repeat for the Sheet. Try **Search chosen files**. If testing **Search all Drive**, grant metadata access and find an unchosen file by name. Check that **Read & edit** only appears after you use **Choose in Picker**.
3. If testing changes, ask to move **Bob test**. Decline once and check the event stayed put. Retry, accept the additional permission and confirm the new time in the provider’s calendar. For mail, use a message to yourself. Test only the enabled actions. Check **Drafts**, **Sent** and the inbox after each action. Review **Access** again.
4. Close and reopen Bob. Repeat the calendar read. Test Microsoft twice, once with a personal Outlook.com account and once with a work or school account that has an Exchange Online mailbox.
5. In **Connections**, find the test address and click **Access**. To forget the sign-in only on this PC, choose **Disconnect → Disconnect**. To end provider access as well, follow the matching path below. Existing events, files and mail remain.
   - For Google, click **Revoke access → Revoke**. This [removes that account’s grants for the whole Google project](https://developers.google.com/identity/protocols/oauth2/web-server#tokenrevoke), including other devices and the second sign-in if you used one project for both. Check the account before confirming.
   - For Microsoft, choose **Revoke access** for a personal account or **Work or school** for a managed account, then **Disconnect and open**. Finish on Microsoft’s page.

   If you already disconnected, or to check that access is gone, open the relevant account page and remove Bob if still listed.

   - **Google** — [Google Account connections](https://myaccount.google.com/connections) → Bob → **See details → Remove access → Confirm**. [Google’s instructions](https://support.google.com/accounts/answer/13533235?hl=en)
   - **Personal Microsoft** — [Apps and services you’ve given access](https://account.live.com/consent/Manage) → Bob → **Edit → Remove these permissions**. Confirm if prompted.
   - **Work or school** — [My Apps](https://myapplications.microsoft.com/) → hover over Bob → **… → Manage your application → Revoke Permissions**. [Only the organization can remove an administrator’s grant](https://support.microsoft.com/en-gb/accounts-billing/work-school/edit-or-revoke-application-permissions-in-the-my-apps-portal).
6. Confirm the disconnected account is gone from Bob and a new request needs sign-in. Remove sample data in the original service.

**If sign-in fails**, check the selected project or directory, desktop client type, test email and return address. For a Google desktop client error, check the client ID against the original registration and Google’s [desktop token exchange instructions](https://developers.google.com/identity/protocols/oauth2/native-app). For **invalid developer key**, check the two website entries, Picker API restriction and matching project number. Keep the key restricted. Retry using the same account in Picker and Bob.

## Google public release

### Verify the website and publish the brand

1. Use [a separate production project](https://developers.google.com/identity/protocols/oauth2/production-readiness/policy-compliance) for Bob. Repeat the Google setup with the production name, contacts, approved artwork, pages and intended scopes. Keep pilot credentials out of production. Test the production registration on a controlled PC.
2. As a project owner or editor, open [Search Console](https://search.google.com/search-console) → property selector → **Add property → Domain**. Enter `example.com` → **Continue**. Choose **TXT** if prompted and copy the verification value.
3. In your domain provider’s DNS settings, click **Add record → TXT**. Use the root host (often `@` or blank), paste the value and save. Return to Search Console → **Verify**. If the record has not reached Google yet, retry later. Leave the record in place. Repeat for each authorized domain. [DNS verification steps](https://support.google.com/webmasters/answer/9008080?hl=en)
4. Check **Branding** and **Data Access** in the production project. Open **Audience → Publish app → Confirm**. This changes the audience to **In production**. Unapproved scopes can still cause warnings and a [lifetime user cap](https://support.google.com/cloud/answer/15549945?hl=en).
5. Click **Branding → Verify Branding**. If prompted, choose **View issues**, correct the details and retry. When you see **Ready to publish**, click **Publish branding** within seven days. [Published branding is required before scope review](https://support.google.com/cloud/answer/15549049?hl=en).

### Record a short film for Google

Use sample data and a fresh grant on the production client. Aim for a few minutes, long enough to show every flow. [Google’s video checklist](https://support.google.com/cloud/answer/13804565?hl=en) and [submission instructions](https://developers.google.com/identity/protocols/oauth2/production-readiness/sensitive-scope-verification) cover what reviewers need.

- [ ] Start in Bob. Show where the user clicks to connect. Show the app name and public client ID in the consent page address bar. Hide credentials, codes, tokens and the callback URL.
- [ ] Switch the consent screen to English. Show the whole permission list, each consent path and the return to Bob.
- [ ] Read a sample event from a selected calendar. Pick a Doc or Sheet and show the result. Explain each permission in captions or narration.
- [ ] Demonstrate each optional prompt and what it enables. Include a Drive-wide search, event change or mail action only when submitted. Show any relevant disclosures and how to revoke access.
- [ ] Open [YouTube Studio](https://studio.youtube.com/) → **Create → Upload videos → Select files**. Complete the details, audience and checks → **Visibility → Unlisted → Save**. Copy the video link and play it in a signed-out window.

### Submit for data access review

1. Open **Google Auth Platform → Verification Center → Data access**. Click **Prepare for verification** when shown. Review the scopes, explain each sensitive or restricted permission, and say why narrower access fails. For example, Bob lists calendars to find which ones to check, then reads event titles and times to answer schedule questions. Free/busy alone omits titles.
2. Add the unlisted video link, relevant feature links and any requested reviewer instructions. Check contact details → **Submit for verification**. Monitor **Verification Center** and the project owners’ and editors’ email. [Google’s submission steps](https://support.google.com/cloud/answer/13461325?hl=en)
3. If requesting restricted scopes, document where the data can travel, including third-party servers and AI services. Google requires an [annual security assessment](https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification) when servers can access or transmit restricted data. Check those data paths separately from where Bob stores registration settings. Follow Google’s [CASA instructions](https://support.google.com/cloud/answer/13465431?hl=en) when contacted. Confirm the assigned assessment and costs before hiring anyone.
4. Check that all production permissions are approved before opening access widely. Repeat review for new sensitive or restricted permissions before enabling them publicly.

## Microsoft public release

### Show your publisher identity

1. Use the publisher’s production registration. If you create a separate **Bob** registration, repeat the Microsoft setup and test both account types with the new client ID.
2. Open **Entra ID → App registrations → Bob → Branding & properties**. Add the home page, privacy statement and terms of service URLs, the support contact where offered and the app logo → **Save**.
3. Under **Publisher domain**, click **Configure a domain** or **Update domain**. Choose **Select a verified domain**, select your custom domain and save. If it is missing, choose **Verify a new domain**.
4. For a new domain, follow [Microsoft’s domain verification steps](https://learn.microsoft.com/en-us/entra/identity-platform/howto-configure-publisher-domain). Have your website host publish the following as JSON at `https://example.com/.well-known/microsoft-identity-association.json`. Replace the placeholder with the **Application (client) ID**. If the file already exists, add Bob to the existing list and retain the other entries.

   ```json
   {"associatedApplications":[{"applicationId":"YOUR-APPLICATION-CLIENT-ID"}]}
   ```

5. Check that the file opens without signing in. Return to Entra → **Verify and save domain**. This proves control of the website. A verified publisher badge takes a separate step.

### Verify the publisher for organizational customers

1. Check whether your company already has a verified Microsoft AI Cloud Partner Program global account. If it does, use that account. Otherwise an authorized Global Administrator can follow [Microsoft’s enrollment guide](https://learn.microsoft.com/en-us/partner-center/enroll/partner-center-enroll-overview) → **Join the program → Partner → Next**. Sign in with the organization’s work account, select the legal entity, review the agreement and click **Enroll** if authorized.
2. In [Partner Center](https://partner.microsoft.com/dashboard), click **Settings → Account settings → Legal info → Verification Summary**. Complete the requested checks. Under **Account settings → Organization profile → Identifiers → MAICPP**, find the global **Partner One ID**. Avoid a location ID.
3. Confirm the app’s directory is associated with that global account. The verification email domain must match the publisher domain or a DNS-verified custom domain in the directory. Use multifactor authentication and the [required roles in both portals](https://learn.microsoft.com/en-us/entra/identity-platform/publisher-verification-overview).
4. In Entra open **App registrations → Bob → Branding & properties → Add Partner ID to verify publisher**. Enter the global ID → **Verify and save**. Check for the verified badge and retry consent with an outside organization. [Publisher verification steps](https://learn.microsoft.com/en-us/entra/identity-platform/mark-app-as-publisher-verified)
5. Publisher verification identifies the organization. Each customer still controls access. These direct desktop registration steps do not involve a Microsoft Store submission or a Google-style demo film.

## Allow time and budget

These are provider estimates, with no guaranteed completion date. Allow extra time for replies, fixes and customer IT decisions.

| Step | What to plan for |
| --- | --- |
| Google brand and scope review | [Automated branding checks](https://support.google.com/cloud/answer/15549049?hl=en) may take minutes. [Google’s review estimates](https://support.google.com/cloud/answer/13463817?hl=en) are 2–3 business days for branding, 10 business days for sensitive scopes and 6 weeks for restricted scopes. |
| Google costs | The [Workspace API Standard tier](https://developers.google.com/workspace/guides/quota-pricing) has no charge within its limits. Scaled usage can cost extra. [Google charges no security assessment fee itself](https://support.google.com/cloud/answer/13463817?hl=en). Independent assessors set their own fees. Get quotes for any required paid assessment and annual renewal. |
| Microsoft identity checks | [Partner Center](https://learn.microsoft.com/en-us/partner-center/enroll/understand-the-verification-process) typically takes 3–5 business days for business verification. [Publisher verification](https://learn.microsoft.com/en-us/entra/identity-platform/publisher-verification-overview) can take minutes once prerequisites are met. Microsoft charges no publisher verification fee and requires no license for the badge. |
| Microsoft usage and approval | [Standard Graph operations](https://learn.microsoft.com/en-us/graph/metered-api-overview) are included with the applicable user licenses. Budget separately for any mailbox, subscription, domain and hosting costs. There is no common deadline for an organization to approve Bob. |
