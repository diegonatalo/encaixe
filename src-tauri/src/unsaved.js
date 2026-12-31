// Whether closing would lose something: the site answers the way it answers a browser tab being closed.
(() => {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
})();
