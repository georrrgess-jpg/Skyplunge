'use strict';
// The pages of the Windows settings that have an address, as Microsoft lists them (read on 25 December 2026):
// https://learn.microsoft.com/en-us/windows/apps/develop/launch/launch-settings
// Those that the list calls deprecated or removed are left out.
module.exports = new Set(`
about activation apps-volume appsfeatures appsfeatures-app appsforwebsites assignedaccess autoplay batterysaver batterysaver-settings batterysaver-usagedetails bluetooth
camera clipboard colors connecteddevices controlcenter crossdevice dateandtime defaultapps delivery-optimization delivery-optimization-activity delivery-optimization-
advanced developers deviceencryption devices-touch devices-touchpad devicestyping-hwkbtextsuggestions deviceusage disksandvolumes display display-advanced display-
advancedgraphics display-advancedgraphics-default easeofaccess-audio easeofaccess-closedcaptioning easeofaccess-colorfilter easeofaccess-colorfilter-adaptivecolorlink
easeofaccess-colorfilter-bluelightlink easeofaccess-cursor easeofaccess-display easeofaccess-eyecontrol easeofaccess-hearingaids easeofaccess-highcontrast easeofaccess-
keyboard easeofaccess-magnifier easeofaccess-mouse easeofaccess-mousepointer easeofaccess-narrator easeofaccess-narrator-isautostartenabled easeofaccess-speechrecognition
easeofaccess-visualeffects emailandaccounts energyrecommendations extras family-group findmydevice fonts gaming-gamebar gaming-gamedvr gaming-gamemode holographic-audio
holographic-headset holographic-management holographic-startupandesktop keyboard keyboard-advanced lockscreen maps maps-downloadmaps mobile-devices mobile-devices-
addphone mobile-devices-addphone-direct mousetouchpad multitasking multitasking-sgupdate network-advancedsettings network-airplanemode network-cellular network-dialup
network-directaccess network-ethernet network-mobilehotspot network-proxy network-status network-vpn network-wifi network-wifisettings nightlight notifications
optionalfeatures otherusers pen personalization personalization-background personalization-colors personalization-lighting personalization-start personalization-start-
places personalization-textinput personalization-textinput-copilot-hardwarekey personalization-touchkeyboard powersleep presence printers privacy privacy-accountinfo
privacy-activityhistory privacy-appdiagnostics privacy-automaticfiledownloads privacy-backgroundspatialperception privacy-broadfilesystemaccess privacy-calendar privacy-
callhistory privacy-contacts privacy-customdevices privacy-documents privacy-downloadsfolder privacy-email privacy-eyetracker privacy-feedback privacy-general privacy-
graphicscaptureprogrammatic privacy-graphicscapturewithoutborder privacy-holographic-environment privacy-location privacy-messaging privacy-microphone privacy-motion
privacy-musiclibrary privacy-notifications privacy-phonecalls privacy-pictures privacy-radios privacy-speech privacy-speechtyping privacy-tasks privacy-videos privacy-
voiceactivation privacy-webcam project provisioning proximity quiethours quietmomentsgame quietmomentspresentation quietmomentsscheduled recovery regionformatting
regionlanguage regionlanguage-bpmfime regionlanguage-cangjieime regionlanguage-chsime-pinyin regionlanguage-chsime-pinyin-domainlexicon regionlanguage-chsime-pinyin-
keyconfig regionlanguage-chsime-pinyin-udp regionlanguage-chsime-wubi regionlanguage-chsime-wubi-udp regionlanguage-jpnime regionlanguage-korime regionlanguage-quickime
remotedesktop savelocations screenrotation search search-moredetails search-permissions signinoptions signinoptions-dynamiclock signinoptions-launchfaceenrollment
signinoptions-launchfingerprintenrollment signinoptions-launchsecuritykeyenrollment sound sound-defaultinputproperties sound-defaultoutputproperties sound-devices speech
startupapps storagepolicies storagerecommendations storagesense tabletmode taskbar themes troubleshoot typing usb videoplayback wheel wifi-provisioning windowsanywhere
windowsdefender windowsinsider windowsinsider-optin windowsupdate windowsupdate-action windowsupdate-activehours windowsupdate-history windowsupdate-optionalupdates
windowsupdate-options windowsupdate-restartoptions windowsupdate-seekerondemand workplace workplace-provisioning workplace-repairtoken yourinfo
`.trim().split(/\s+/));
