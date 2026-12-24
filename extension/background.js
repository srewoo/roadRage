// The game needs a whole tab for its canvas and keyboard. Opening one of
// the extension's own pages requires no permissions.
chrome.action.onClicked.addListener(() => {
  chrome.tabs.create({url: chrome.runtime.getURL('index.html')})
})
