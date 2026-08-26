(() => {
  const LS = 'joe-yt-config';
  let player = null;
  let videos = [];

  const els = {
    list: document.getElementById('list'),
    meta: document.getElementById('meta'),
    output: document.getElementById('output'),
    wrap: document.getElementById('player-wrap'),
    modal: document.getElementById('modal'),
    playlist: document.getElementById('playlist'),
    apiKey: document.getElementById('api-key')
  };

  function cfg() {
    try { return JSON.parse(localStorage.getItem(LS) || '{}'); }
    catch { return {}; }
  }
  function saveCfg() {
    const data = {
      playlist: els.playlist.value.trim(),
      apiKey: els.apiKey.value.trim(),
      output: els.output.value
    };
    localStorage.setItem(LS, JSON.stringify(data));
    return data;
  }

  function parsePlaylistId(input) {
    if (!input) return '';
    try {
      const u = new URL(input);
      return u.searchParams.get('list') || '';
    } catch {
      return input.replace(/^PL/i, input.startsWith('PL') ? 'PL' : '') && /^(PL|UU|LL|FL|[\w-]{10,})$/.test(input) ? input : input;
    }
  }

  function extractId(raw) {
    const s = (raw || '').trim();
    const m = s.match(/[?&]list=([^&]+)/);
    if (m) return decodeURIComponent(m[1]);
    if (/^PL/.test(s) || s.length >= 10) return s;
    return '';
  }

  window.onYouTubeIframeAPIReady = function () {
    player = new YT.Player('player', {
      height: '100%',
      width: '100%',
      playerVars: { playsinline: 1, rel: 0, modestbranding: 1 },
      events: {
        onReady() {}
      }
    });
  };

  async function fetchPlaylist(playlistId, apiKey) {
    const items = [];
    let pageToken = '';
    do {
      const url = new URL('https://www.googleapis.com/youtube/v3/playlistItems');
      url.searchParams.set('part', 'snippet,contentDetails,status');
      url.searchParams.set('maxResults', '50');
      url.searchParams.set('playlistId', playlistId);
      url.searchParams.set('key', apiKey);
      if (pageToken) url.searchParams.set('pageToken', pageToken);
      const res = await fetch(url.toString());
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'YouTube API error');
      (data.items || []).forEach(it => items.push(it));
      pageToken = data.nextPageToken || '';
    } while (pageToken);
    return items;
  }

  function render(items) {
    const playable = items.filter(it => {
      const id = it.contentDetails?.videoId;
      const st = it.status?.privacyStatus;
      return id && st !== 'privacyStatusUnspecified';
    });
    videos = playable.map(it => ({
      id: it.contentDetails.videoId,
      title: it.snippet?.title || 'Untitled',
      channel: it.snippet?.videoOwnerChannelTitle || it.snippet?.channelTitle || '',
      thumb: it.snippet?.thumbnails?.medium?.url || it.snippet?.thumbnails?.default?.url || '',
      published: it.snippet?.publishedAt || ''
    })).filter(v => v.title !== 'Private video' && v.title !== 'Deleted video');

    els.meta.textContent = videos.length + ' videos · Playlist Joe';
    if (!videos.length) {
      els.list.innerHTML = '<div class="state">No playable videos found. Check the playlist URL and API key.</div>';
      return;
    }
    els.list.innerHTML = videos.map((v, i) => `
      <button class="item" data-i="${i}" type="button">
        <img class="thumb" alt="" src="${v.thumb}" />
        <div class="item-body">
          <div class="item-title">${escapeHtml(v.title)}</div>
          <div class="item-meta">${escapeHtml(v.channel)}</div>
        </div>
      </button>`).join('');

    els.list.querySelectorAll('.item').forEach(btn => {
      btn.addEventListener('click', () => playIndex(Number(btn.dataset.i)));
    });
  }

  function escapeHtml(s) {
    return String(s || '').replace(/[&<>"']/g, m => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[m]);
  }

  function playIndex(i) {
    const v = videos[i];
    if (!v) return;
    document.querySelectorAll('.item').forEach((el, idx) => el.classList.toggle('active', idx === i));
    const mode = els.output.value;
    if (mode === 'app') {
      window.location.href = 'youtube://watch?v=' + encodeURIComponent(v.id);
      setTimeout(() => {
        window.location.href = 'https://www.youtube.com/watch?v=' + encodeURIComponent(v.id);
      }, 700);
      return;
    }
    if (mode === 'web') {
      window.location.href = 'https://www.youtube.com/watch?v=' + encodeURIComponent(v.id);
      return;
    }
    els.wrap.classList.add('playing');
    if (player && player.loadVideoById) {
      player.loadVideoById({ videoId: v.id, startSeconds: 0 });
    } else {
      const iframe = document.querySelector('#player iframe');
      if (iframe) iframe.src = 'https://www.youtube.com/embed/' + v.id + '?autoplay=1&playsinline=1&rel=0';
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function loadAll() {
    const c = cfg();
    const id = extractId(c.playlist || els.playlist.value);
    const key = c.apiKey || els.apiKey.value.trim();
    if (!id || !key) {
      els.list.innerHTML = '<div class="state">Add the Joe playlist URL and a YouTube API key in Settings.</div>';
      els.modal.classList.add('open');
      return;
    }
    els.list.innerHTML = '<div class="state">Loading Joe…</div>';
    try {
      const items = await fetchPlaylist(id, key);
      render(items);
    } catch (err) {
      els.list.innerHTML = '<div class="state">' + escapeHtml(err.message) + '</div>';
    }
  }

  document.getElementById('btn-settings').addEventListener('click', () => els.modal.classList.add('open'));
  document.getElementById('btn-close').addEventListener('click', () => els.modal.classList.remove('open'));
  document.getElementById('btn-save').addEventListener('click', () => {
    saveCfg();
    els.modal.classList.remove('open');
    loadAll();
  });
  els.output.addEventListener('change', () => {
    const c = cfg();
    c.output = els.output.value;
    localStorage.setItem(LS, JSON.stringify(c));
  });

  const saved = cfg();
  if (saved.playlist) els.playlist.value = saved.playlist;
  if (saved.apiKey) els.apiKey.value = saved.apiKey;
  if (saved.output) els.output.value = saved.output;
  loadAll();
})();
