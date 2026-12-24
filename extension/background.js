'use strict';

// The game needs a full tab: a toolbar popup is capped at 800x600 and closes
// on blur, which would end a ride. One click opens the game, or returns to it
// when it is already open, so a second click never starts a second race.
const GAME_PAGE = 'index.html';

async function openGame() {
  const contexts = await chrome.runtime.getContexts({contextTypes: ['TAB']});
  const open = contexts.find(context => context.tabId >= 0);
  if (!open) {
    await chrome.tabs.create({url: chrome.runtime.getURL(GAME_PAGE)});
    return;
  }
  await chrome.tabs.update(open.tabId, {active: true});
  await chrome.windows.update(open.windowId, {focused: true});
}

chrome.action.onClicked.addListener(() => {
  openGame().catch(error => console.error('roadRage could not open the game tab', error));
});
