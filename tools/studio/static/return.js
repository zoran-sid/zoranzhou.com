if (
  /^#(writing|automation|history|ticket|track\/new|(?:draft|resume)\/[a-f0-9-]{36})$/.test(
    location.hash,
  )
) {
  document.querySelector("a").href =
    "/login?open=" + encodeURIComponent(location.hash.slice(1));
}
