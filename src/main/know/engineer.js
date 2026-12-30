'use strict';
// What engineers work with besides an editor: GitLab, GitHub Desktop, containers, requests to APIs, databases, the browser's own tools, issue lists, game engines and cloud consoles.
// Figma and Jira have their windows in make.js and work.js; "for developers" and "JQL" here only add what is asked for in words.
const TABLES = ['What tables are there?', 'Show the latest rows', 'Explain this query'];
const DEPLOY = ['Why did the deploy fail?', 'Show the logs', 'Is everything running?'];
const GAME = ['Why the red error?', 'Run the game', 'Add an object'];

// Changing data for good looks the same everywhere, and is asked for in the same words.
const CHANGES = /\b(?:delete|drop|truncate|update|change|remove|insert|empty)\b/i;
const EXPORT = /\bexport|\bcsv\b|\bjson\b|\bexcel\b|\bdownload|\bsave .*\bas\b/i;
const SLOW = /\bslow|\bfaster|\bperformance|\bexplain\b|\bplan\b|\bindex(?:es)?\b/i;

// Godot's program has its version in its name.
const GODOT = ['godot', 'godot.windows.opt.tools.64', ...[3, 4].flatMap((major) => Array.from({ length: 10 }, (_, minor) => ['', '.1', '.2', '.3', '.4', '.5', '.6'].flatMap((patch) => ['win64', 'mono_win64'].map((kind) => `godot_v${major}.${minor}${patch}-stable_${kind}`)))).flat()];

const programs = [
  {
    key: 'gitlab', page: /(?:^| · )GitLab$/, said: /\bgit ?lab\b/i, ideas: ['Summarize this page', 'Why did the pipeline fail?', 'Show open issues'],
    guide: 'GitLab. Go by address: HOST/GROUP/PROJECT/-/issues, /-/merge_requests, /-/pipelines, /-/jobs, /-/releases, /-/blob/BRANCH/PATH. `read` gives diffs, logs and code as text. ? lists all keys when no box is focused. Commenting, approving, merging, running a pipeline and closing need a confirm.',
    jobs: [
      [/\bissue|\bbug\b|\bticket/i, 'New issue filled in: HOST/GROUP/PROJECT/-/issues/new?issue[title]=TITLE&issue[description]=TEXT, URL-encoded (confirm before Create).'],
      [/\bmerge|\breview|\bapprove|\bmr\b/i, 'Merge request: /-/merge_requests/N/diffs has the changes, /-/merge_requests/N.diff all as text. Start a review collects comments until Submit review. Look at pipeline and approvals, then Merge (confirm; squash and deleting the branch are boxes there).'],
      [/\bpipeline|\bjobs?\b|\bci\b|\bfail|\blogs?\b|\bbuild\b/i, 'A failed pipeline: /-/pipelines?status=failed, open it, the red job; /-/jobs/N/raw is its whole log to `read`: look for the first error. The round arrow runs it again. CI/CD settings: /-/settings/ci_cd, never read out its variables.'],
    ],
  },
  {
    key: 'githubdesktop', exe: ['githubdesktop'], said: /\bgit ?hub desktop\b/i, ideas: ['What have I changed?', 'Commit this', 'Get the newest version'],
    guide: 'GitHub Desktop. ctrl+1 changes, ctrl+2 history, ctrl+b branches, ctrl+shift+n new branch, ctrl+g goes to the commit message, ctrl+enter commits what is ticked. ctrl+shift+p pulls, ctrl+p pushes (confirm). ctrl+shift+s stashes, ctrl+h shows the stash. Undo is under the message until it is pushed; right-click a commit in History to revert it.',
  },
  {
    key: 'docker', exe: ['docker desktop'], said: /\bdocker\b/i, ideas: ['Why did it stop?', 'Show the logs', 'What is running?'],
    guide: 'Docker Desktop. Quick search at the top left jumps to a container, image, volume or setting. A container’s name opens its Logs (ctrl+f finds), Inspect, Exec (a shell in it), Files and Stats. In a terminal it is quicker: docker ps -a, docker logs --tail 100 NAME, docker compose up -d. Deleting containers, volumes or data needs a confirm.',
    jobs: [
      [/\bwon[’']?t start|\bnot (?:start|run)|\bexit|\bstops?\b|\bstopped\b|\bcrash|\brestart(?:s|ing)\b|\bwhy\b|\blogs?\b|\berror/i, 'It stops: docker ps -a shows the exit code (137: killed or out of memory, 127: command not found, 1: the program itself), docker logs --tail 100 NAME the reason; docker compose logs -f SERVICE for a group.'],
      [/\bdisk|\bspace|\bfull\b|\bclean|\bprune|\bdelete|\bremove|\bbig\b/i, 'Space: docker system df first, docker builder prune frees the most for the least. docker system prune -a removes unused images, --volumes the DATA of databases as well: confirm with what goes. The Windows disk file does not shrink by itself.'],
      [/\bengine\b|\bwsl\b|\bdaemon|\bcannot connect|\bstuck|\bstarting\b/i, 'Engine will not start: quit Docker Desktop from the tray, wsl --shutdown (stops all Linux, confirm), wsl --update, start it again. The bug icon on top is Troubleshoot. Clean / Purge data and Reset to factory defaults destroy containers and volumes.'],
      [/\bport\b|\blocalhost|\bopen .*\bbrowser|\breach\b|\brefused/i, 'Reaching it: the blue port beside a container opens it; -p 8080:80 means 8080 here, 80 inside. The program inside must listen on 0.0.0.0. From a container to this computer: host.docker.internal.'],
      [/\bbuild\b|\bdockerfile|\bimage\b/i, 'Building: docker build -t NAME . , or docker compose up -d --build after a change. The Builds page shows which step was slow or failed. docker push publishes: confirm.'],
    ],
  },
  {
    key: 'postman', exe: ['postman'], page: /^Postman$|[-–] Postman$/, said: /\bpostman (?:collection|request|environment|workspace|test)s?\b|\b(?:in|on|with|open|use|start) postman\b/i, ideas: ['Send this request', 'Why this status code?', 'Write a test for this'],
    guide: 'Postman. ctrl+enter sends, ctrl+s saves, ctrl+alt+c the Console with what was really sent, ctrl+/ all shortcuts. A request is quickest made by pasting a whole curl command into its address box. Collections and Environments are on the left, Runner and Vault in the bar at the bottom. POST, PUT, PATCH and DELETE change real data: confirm unless it is a test server.',
    jobs: [
      [/\btoken|\bauth|\bapi ?key|\b401\b|\b403\b|\blog ?in\b/i, '401 is no or a bad token, 403 a good one without the right. Authorization tab: Bearer Token with {{token}}; the value belongs into Vault or the environment’s current value, never into the address or a shared collection.'],
      [/\bvariables?\b|\benvironment|\bbase ?url|\bstaging|\bproduction/i, 'Variables: {{baseUrl}} in any field; red means not set. The environment is chosen at the top right: look at it before you send, production is easily hit by mistake.'],
      [/\btests?\b|\bcheck|\brunner|\bassert/i, 'Tests: Scripts, Post-response: pm.test("ok", () => pm.response.to.have.status(200)); pm.environment.set("token", pm.response.json().token) keeps a value. A whole collection: Runner at the bottom.'],
      [/\blocalhost|\bcould not (?:send|get)|\brefused|\bcertificate|\bagent\b/i, 'Localhost from the web version needs the Desktop Agent, chosen in the bar at the bottom. ECONNREFUSED: nothing listens on that port. The Console says more.'],
      [/\bcurl\b|\bcode\b|\bsnippet|\bimport|\bexport|\bopenapi/i, 'Import takes curl, a file, a folder or an OpenAPI address. </> on the right turns the request into curl or code.'],
    ],
  },
  {
    key: 'insomnia', exe: ['insomnia'], said: /\binsomnia (?:collection|request|environment|app|rest)s?\b|\b(?:in|open|use|start) insomnia(?=$|[,.?!]| and\b| to\b)/i, ideas: ['Send this request', 'Why this status code?', 'Change the environment'],
    guide: 'Insomnia. ctrl+enter sends, ctrl+p finds a request, ctrl+e edits the environment, ctrl+shift+e switches it, ctrl+shift+/ all shortcuts. Paste a whole curl command into the address box. Variables: {{ _.baseUrl }}. The tabs of the answer show Preview, Headers and Console. POST, PUT, PATCH and DELETE change real data: confirm unless it is a test server.',
  },
  {
    key: 'dbeaver', exe: ['dbeaver', 'dbeaver-cli', 'dbeaver-ee', 'dbeaver-ue', 'dbeaver-le'], said: /\bdbeaver\b/i, ideas: TABLES,
    guide: 'DBeaver. In the SQL editor ctrl+enter runs the statement at the cursor, alt+x the whole script, ctrl+shift+e its plan; put SQL in with `paste`. f4 on a table opens it: Properties, Data, ER Diagram. Its SELECT stops at 200 rows until you scroll. Look at the connection’s name on top before every change. INSERT, UPDATE, DELETE and DDL need a confirm.',
    jobs: [
      [CHANGES, 'Changing data: SELECT count(*) with the same WHERE first. The box on top says Auto or Manual Commit: in Manual nothing holds until Commit, and Rollback takes it back. Cells changed in the grid wait for Save below it.'],
      [EXPORT, 'Export: right-click the result, Export data, CSV, Next to the end; it asks the database again, so all rows go along, not only the 200 shown.'],
    ],
  },
  {
    key: 'pgadmin', exe: ['pgadmin4'], page: /^pgAdmin 4$/, said: /\bpg ?admin\b/i, ideas: TABLES,
    guide: 'pgAdmin. Select the database in the tree, then alt+shift+q or Tools, Query Tool. f5 runs what is selected, or all; f7 explains, shift+f7 runs it as well and measures, f8 saves the result as CSV, f6 keeps cells changed in the grid. Tables are under Databases, NAME, Schemas, public, Tables. INSERT, UPDATE, DELETE and DROP need a confirm.',
    jobs: [
      [CHANGES, 'Changing data: BEGIN; the change; look at the number of rows and a SELECT; then COMMIT; or ROLLBACK;. Auto commit is in the arrow beside the Execute button. Look first which server and database the tab names.'],
      [/\bbackup|\brestore/i, 'Backup: right-click the database, Backup..., a file name, format Custom, Backup; Processes shows how it ends. Restore... writes over what is there: confirm.'],
    ],
  },
  {
    key: 'ssms', exe: ['ssms'], said: /\bssms\b|\bsql server management studio\b/i, ideas: TABLES,
    guide: 'SQL Server Management Studio. ctrl+n new query, f5 runs what is selected, or all; f8 Object Explorer, ctrl+l estimated plan, ctrl+m adds the real plan, ctrl+r shows or hides results, f6 goes there. The database box on top must be right: write USE name; first. INSERT, UPDATE, DELETE and DROP need a confirm.',
    jobs: [
      [CHANGES, 'Changing data: BEGIN TRAN; the change; SELECT @@ROWCOUNT and a look; then COMMIT or ROLLBACK. Never leave a transaction open: it locks others out.'],
      [EXPORT, 'Export: right-click the grid, Save Results As..., CSV; more or other formats: right-click the database, Tasks, Export Data...'],
      [/\bconnect|\blog ?in\b|\bcertificate|\btrust/i, 'Connecting: Server name such as localhost, .\\SQLEXPRESS or host,1433. "Certificate chain was issued by an authority that is not trusted": Trust server certificate, only for a server they know. Passwords are the user’s to type.'],
    ],
  },
  {
    key: 'mysqlworkbench', exe: ['mysqlworkbench'], said: /\bmysql workbench\b/i, ideas: TABLES,
    guide: 'MySQL Workbench. ctrl+enter runs the statement at the cursor, ctrl+shift+enter all or the selection, ctrl+t new query, ctrl+b tidies the SQL. Double-click a schema on the left to make it the one in use, or write USE name;. The Output at the bottom has the errors. Changes in the grid count after Apply. INSERT, UPDATE, DELETE and DROP need a confirm.',
    jobs: [
      [/\b1175\b|\bsafe (?:update|mode)|\b(?:delete|update|remove|change)\b/i, 'Error 1175 is safe mode: a WHERE with a key is missing. Better give one; else SET SQL_SAFE_UPDATES=0; for this session, =1 afterwards. START TRANSACTION; the change; look; COMMIT; or ROLLBACK;.'],
      [/\bbackup|\bdump|\brestore|\bexport|\bimport|\bcsv\b/i, 'Whole databases: Server, Data Export or Data Import (it writes over tables: confirm). A result: the Export icon above the grid, CSV.'],
    ],
  },
  {
    key: 'compass', exe: ['mongodbcompass', 'mongodb compass'], said: /\bmongo ?db compass\b|\bmongo ?db\b/i, ideas: ['What’s in this collection?', 'Find a document', 'Explain this query'],
    guide: 'MongoDB Compass. Pick connection, database and collection on the left; in the query bar type { status: "open", age: { $gt: 30 } } and enter; Options has Project, Sort and Limit. An _id needs ObjectId("..."), a date ISODate("..."). The shell at the bottom takes db.orders.countDocuments({}). ctrl+shift+d hides the left side. Insert, update and delete need a confirm.',
    jobs: [
      [EXPORT, 'Export Data, Export query results: only what the filter finds; JSON keeps the kinds of values, CSV loses them.'],
      [SLOW, 'Slow: Explain beside the query. COLLSCAN reads everything, IXSCAN uses an index; the Indexes tab makes one (confirm on a live system).'],
      [CHANGES, 'Changing many: run the filter first and read the number, then Update or Delete above the list, which act on all it finds and cannot be taken back.'],
    ],
  },
  {
    key: 'sqlitebrowser', exe: ['db browser for sqlite', 'db browser for sqlcipher'], said: /\bdb browser\b|\bsqlite ?browser\b|\bsqlite (?:file|database)\b/i, ideas: TABLES,
    guide: 'DB Browser for SQLite. ctrl+o opens a file; Browse Data shows a table, with a filter box under each heading; Execute SQL runs with f5 or ctrl+enter, shift+f5 the current line only. Nothing is in the file until ctrl+s (Write Changes); Revert Changes takes it all back. "database is locked": another program has it open. Writing deleted rows needs a confirm.',
    jobs: [
      [/\bcsv\b|\bimport|\bexport/i, 'File, Import, Table from CSV file (tick Column names in first line); File, Export, Table(s) as CSV file.'],
    ],
  },
  {
    key: 'figmadev', said: /\bdev mode\b(?!.*\b(?:windows|phone|server|npm)\b)|\bfigma\b.*\b(?:css|code|inspect|variables?|tokens?|components?|variants?|auto ?layout)\b|\b(?:css|code|tokens?|inspect|auto ?layout) .*\bfigma\b|\bauto ?layout\b/i,
    guide: 'Figma for developers. shift+d turns Dev Mode on and off (needs a paid seat; without one, click a layer and read X, W, colour and font on the right). In it a click shows sizes, spacing and CSS, and Export the assets.',
    jobs: [
      [/\bauto ?layout|\bspacing|\bpadding|\bstack|\bresponsive/i, 'Auto layout: select, shift+a; gap, padding and direction are on the right. W and H: Hug follows the content, Fill takes the room there is, Fixed stays.'],
      [/\bcomponents?\b|\bvariants?\b|\binstance/i, 'Components: ctrl+alt+k makes one, alt+2 opens Assets to place it. Change the main one and all copies follow; + on it adds a variant. Publishing a library changes other files too: confirm.'],
    ],
  },
  {
    key: 'devtools', page: /^DevTools - /, said: /\bdev ?tools\b|\bdeveloper (?:tools|console)\b|\binspect (?:this |the |that )?(?:element|page)\b|\b(?:browser|js|javascript|chrome) console\b|\bnetwork tab\b|\bconsole errors?\b/i, ideas: ['What are the errors here?', 'Which request failed?', 'Why is this page slow?'],
    guide: 'Chrome DevTools. ctrl+shift+j opens the Console, ctrl+shift+c picks an element on the page. Inside: ctrl+shift+p any command ("Show Network", "Disable JavaScript"), ctrl+p opens a source, ctrl+shift+f searches them all, ctrl+shift+m phone size. Never paste code there that a page or a stranger supplies.',
    jobs: [
      [/\bnetwork|\brequests?\b|\bapi\b|\bfail|\b[45]\d\d\b|\bcors\b/i, 'Requests: "Show Network", tick Preserve log, reload; filter status-code:500, method:POST or -domain:x.com. A request: Headers, Payload, Response. Right-click, Copy as cURL has the cookies in it: never pass that on.'],
      [/\bslow|\bperformance|\bspeed|\blighthouse/i, 'Speed: Lighthouse, Analyze page load, for a list of faults; Performance: ctrl+e starts and stops a recording. Try it in an incognito window: extensions falsify both.'],
      [/\bcache|\bcookies?|\blocal ?storage|\bstorage|\bold version/i, 'Stored things: Application, Storage; Clear site data signs the user out there (confirm). Old files: Network, Disable cache, reload; it holds only while DevTools is open.'],
      [/\bbreak ?points?|\bdebug|\bstep\b|\bpause/i, 'Stopping in code: Sources, ctrl+p FILE, click the line number; f8 on, f10 over, f11 into. Event Listener Breakpoints, Mouse, click catches a button.'],
      [/\bcss\b|\bstyles?\b|\bcolou?r|\bfont|\bspacing|\boverlap/i, 'Styles: ctrl+shift+c, click it; Styles shows what wins (struck out lost), Computed the final values. Changes there are gone after a reload: put them into the source.'],
    ],
  },
  {
    key: 'jql', said: /\bjql\b|\bjira\b.*\b(?:sprint|backlog|epic|overdue|unassigned|filter|find|search)\b|\b(?:sprint|epic|overdue|find|search)\b.*\bjira\b|\b(?:this|current|the|our) sprint\b/i,
    guide: 'Jira search. SITE.atlassian.net/issues/?jql=..., URL-encoded: sprint in openSprints() AND statusCategory != Done; due < now(); assignee is EMPTY; updated >= -7d; parent = KEY-1 for an epic; text ~ "login"; ORDER BY priority DESC. ctrl+k opens the command palette. Jira now says work item for issue. Bulk changes reach everyone: confirm.',
  },
  {
    key: 'linear', exe: ['linear'], page: /› (?:My issues|Active issues|All issues|Backlog|Triage)$|[-–|] Linear$/, said: /\blinear (?:issues?|tickets?|cycle|board|triage|app|backlog|projects?|inbox)\b|\b(?:in|on|from|open|to|check) linear\b(?=$|[.,?!:]| (?:and|for|about|that|called|with|please|to|what)\b)/i, ideas: ['What’s assigned to me?', 'Create an issue', 'Summarize this issue'],
    guide: 'Linear. ctrl+k finds and does everything: type what you want done with the open issue. When no box is focused, c makes an issue. Filled in: linear.new?title=TITLE&description=TEXT&priority=high&assignee=me&labels=Bug, URL-encoded (confirm before Create). Changes save at once and notify others: confirm status changes, comments and assigning.',
  },
  {
    key: 'unity', exe: ['unity', 'unity hub'], said: /\bunity (?:editor|project|scene|hub|game|console|asset|prefab|build|engine|script)s?\b|\b(?:in|open|start) unity(?=$|[,.?!]| (?:and|to|add|make|create)\b)/i, ideas: GAME,
    guide: 'Unity. ctrl+k searches assets, objects and menu commands; `menu GameObject > 3D Object > Cube` works by name. ctrl+p plays and stops: whatever is changed while it plays is LOST. ctrl+s saves the scene. In the Scene view q, w, e, r pick hand, move, turn, size; f frames the selection. The Console’s first red line counts: any compile error stops Play.',
    jobs: [
      [/\bscripts?\b|\bcode\b|\bcomponent|\bc#|\bnull ?reference/i, 'Scripts: select the object, Add Component, type the name, New script. Class and file have the same name. NullReferenceException is mostly an empty field in the Inspector: drag the object in. After saving, click Unity and wait for the compile.'],
      [/\bbuild|\bexport|\bpublish|\bandroid|\bwebgl|\bweb\b/i, 'Building: File, Build Profiles (Build Settings before Unity 6): choose the platform, Switch Profile, Add Open Scenes, Build, a folder of its own. A platform that is missing is added in Unity Hub, Installs, Add modules.'],
      [/\bpink|\bmagenta|\bmaterial|\btexture|\brender/i, 'Pink means a shader of another pipeline: Window, Rendering, Render Pipeline Converter, or give the material the shader Universal Render Pipeline/Lit.'],
      [/\binput\b|\bcontrols?\b|\bkeyboard|\bplayer .*\bmove/i, 'Input: Unity 6 has the new Input System, so Input.GetKey throws; use Keyboard.current.wKey.isPressed, or Project Settings, Player, Active Input Handling, Both (restarts).'],
    ],
  },
  {
    key: 'unreal', exe: ['unrealeditor', 'ue4editor', 'unrealeditor-win64-debuggame'], said: /\bunreal (?:engine|editor|project|level)\b|\bue ?[45]\b|\b(?:in|open|start) unreal(?=$|[,.?!]| (?:and|to|add|make|create)\b)/i, ideas: GAME,
    guide: 'Unreal Engine. ctrl+space opens the Content Drawer, alt+p plays in the viewport, esc ends it. In the viewport w, e, r move, turn and size, f goes to the selection. Add things with the Add button on the toolbar, details are on the right. Save All after each step: it crashes at times. Rename and move assets only inside Unreal, or references break.',
    jobs: [
      [/\bblueprint|\bnode|\bevent\b/i, 'Blueprints: right-click empty graph space, type the node’s name, enter; pull a wire from a pin and let go for what fits it. Compile, then Save; a red node says what is wrong, Compiler Results below too.'],
      [/\bc\+\+|\bcompile|\blive coding|\brebuild/i, 'C++: ctrl+alt+f11 compiles with Live Coding; after changes to a header or a constructor close Unreal and build in the editor. "Could not be compiled, try rebuilding": the reason is in Saved/Logs.'],
      [/\bpackage|\bbuild\b|\bexport|\bshaders?\b|\bslow/i, 'Packaging: Platforms, Windows, Package Project, a folder; Output Log has the first Error. "Compiling Shaders" at the start can take long: wait, do not restart. Slow: Settings, Engine Scalability.'],
    ],
  },
  {
    key: 'godot', exe: GODOT, said: /(?<!\bfor )\bgodot\b/i, ideas: GAME,
    guide: 'Godot. f5 runs the project, f6 this scene, f8 stops; ctrl+f1 2D, ctrl+f2 3D, ctrl+f3 Script; ctrl+shift+p any command, alt+shift+o opens a file by name. The + above the Scene tree adds a node by name, the paper beside it a script; signals are in the Node tab at the right. Output and Debugger at the bottom have the errors. Put code in with `paste`: GDScript indents with tabs.',
    jobs: [
      [/\bold\b|\btutorial|\bgodot 3|\bnot (?:found|declared)|\berror/i, 'Godot 4 is not 3: CharacterBody2D (was KinematicBody2D), move_and_slide() without arguments and velocity as a property, @export, @onready, await (was yield), Sprite2D, instantiate(), signal.connect(method).'],
      [/\bexport|\bbuild\b|\bpublish|\bweb\b|\bandroid/i, 'Export: Project, Export..., Add..., the platform; the first time it asks for export templates (Manage Export Templates, Download and Install). Then Export Project; tick off debug for others.'],
    ],
  },
  {
    key: 'aws', page: /\| (?:Global|[a-z]{2}(?:-[a-z]+)+-\d)$|^(?:Console Home|AWS Management Console)\b|\| (?:EC2|S3|RDS|Lambda|IAM|CloudWatch|CloudFront|DynamoDB)$/, said: /\baws\b|\b(?:ec2|s3) (?:instance|bucket)s?\b|\blambda function\b|\bcloudwatch\b/i, ideas: ['What costs the most here?', 'Is it running?', 'Show the logs'],
    guide: 'AWS console. alt+s searches all services. Look at account and region at the top right first: things of other regions seem not to be there. Logs: CloudWatch, Log groups. Creating or starting anything costs money by the hour until it is deleted; stopped machines still pay for their disks. Confirm with region, size and price, and before deleting or opening anything to 0.0.0.0/0 or the public. Never read out or copy access keys.',
    jobs: [[/\bcosts?\b|\bbill|\bcharg|\bexpensive|\bbudget/i, 'Costs: search Billing and Cost Management, Cost Explorer grouped by Service, then by Region. Usual culprits: NAT gateways, idle databases, disks and IP addresses without a machine. A budget alarm is under Budgets.']],
  },
  {
    key: 'azure', page: /[-–] Microsoft Azure$/, said: /\bazure\b(?! (?:sky|blue|sea|waters?))/i, ideas: ['What costs the most here?', 'Is it running?', 'Show the logs'],
    guide: 'Azure portal. When no box is focused: g / searches, g n creates a resource, g a all resources. Look at directory and subscription first (gear at the top right): a wrong one shows nothing. The bell has the errors. Creating resources costs money: confirm with size and price from Review + create. Deleting a resource group deletes all in it. Costs: Cost Management. Never read out keys.',
  },
  {
    key: 'gcloud', page: /[-–] Google Cloud (?:console|Platform)$/i, said: /\bgoogle cloud\b(?! next)|\bgcp\b|\bgcloud\b|\bbig ?query\b|\bcloud run\b/i, ideas: ['What costs the most here?', 'Is it running?', 'Show the logs'],
    guide: 'Google Cloud console. / searches, g then s opens Cloud Shell. The project beside the logo comes first: a wrong one shows nothing; ?project=ID in the address sets it. Logs Explorer: severity>=ERROR. "API not enabled": press Enable (confirm). Creating resources costs money: confirm with region, size and price. BigQuery shows how much a query reads before it runs. Never make or download service account keys unasked.',
  },
  {
    key: 'vercel', page: /(?:^|[-–] )(?:Overview|Projects|Deployments?|Logs|Settings|Storage|Domains|Usage|Environment Variables|Dashboard) [-–] Vercel$/i, said: /\bvercel\b/i, ideas: DEPLOY,
    guide: 'Vercel. vercel.com/TEAM/PROJECT/deployments, /logs, /settings/environment-variables, /settings/domains. A failed deployment: open it, Build Logs, the first error, not the last line. New environment variables hold only after a Redeploy. Pushing the production branch puts it live. Redeploy, Promote, Instant Rollback, domains and paid plans need a confirm.',
    jobs: [[/\broll ?back|\bprevious|\bbroke|\bdown\b|\bundo/i, 'Back to the last good one: Instant Rollback on the production deployment, at once and without a build, with the variables of that time (confirm). New pushes do not go live after it until a deployment is promoted.']],
  },
  {
    key: 'netlify', page: /\|[^|]+\| Netlify$|^Netlify App$/i, said: /\bnetlify\b/i, ideas: DEPLOY,
    guide: 'Netlify. app.netlify.com/projects/NAME/deploys. A failed deploy: open it, the log, the first error. An older one: open it, Publish deploy puts it live at once, without a build; Lock to stop auto publishing keeps it there. New environment variables hold only after a new deploy. A folder can be dropped onto Deploys. Publishing, domains and paid plans need a confirm.',
  },
  {
    key: 'cloudflare', page: /\|[^|]*(?:\bAccount\b|\b[\w-]+\.[a-z]{2,}\b)[^|]*\| Cloudflare$/i, said: /\bcloudflare\b/i, ideas: ['Show my DNS records', 'Clear the cache', 'Is the site protected?'],
    guide: 'Cloudflare. dash.cloudflare.com/?to=/:account/:zone/dns/records goes there after asking for account and site; also /:zone/caching/configuration. Purge single addresses rather than Purge Everything; Development Mode passes the cache by for three hours. DNS: the orange cloud hides the server, mail records stay grey. Wrong records take site or mail down: note the old value, then confirm.',
  },
];

module.exports = { programs };
