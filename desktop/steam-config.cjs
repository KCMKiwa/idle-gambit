"use strict";
// Steam settings for release builds (see steam/README.md). Packaged with the game.
//
// appId                 Your app id from the Steamworks partner site (a number such as 1234560), or
//                       null. Release builds without an app id run without Steam. Development runs
//                       fall back to 480 (Valve's test app); STEAM_APP_ID or a steam_appid.txt next
//                       to the executable override this value.
// relaunchThroughSteam  Opt-in guard for release builds: when the game is started outside Steam
//                       (double-clicking the .exe), Steam starts it again through the Steam client
//                       (SteamAPI_RestartAppIfNecessary). Only used when the app is packaged and appId
//                       is a real app id (not 480). Leave it false until the app id is set and the
//                       game has been tested from the Steam client.
module.exports = {
  appId: null,
  relaunchThroughSteam: false,
};
