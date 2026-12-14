/**
 * Videos that load when asked for. The page shows each video's picture with a play button
 * (<button data-video="YouTube id">); the YouTube player, which is heavy, is only fetched
 * when the visitor presses play, and then starts right away.
 */

/** The player's address for a video, starting to play at once. */
export function playerUrl(id) {
  return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1`;
}

/** Make every play button under root swap itself for its player when pressed. */
export function mountVideos(root) {
  root.querySelectorAll('button[data-video]').forEach((button) => {
    button.addEventListener('click', () => {
      const frame = root.ownerDocument ? root.ownerDocument.createElement('iframe') : root.createElement('iframe');
      frame.src = playerUrl(button.dataset.video);
      frame.title = button.getAttribute('aria-label') || '';
      frame.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
      frame.referrerPolicy = 'strict-origin-when-cross-origin';
      frame.allowFullscreen = true;
      button.replaceWith(frame);
      frame.focus();
    });
  });
}
