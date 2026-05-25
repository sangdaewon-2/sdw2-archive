'use strict';

const BOARDS = {
  CpEC: '사업진행사항',
  CpL0: '공문서(수신)',
  CpLL: '공문서(발신)',
  CpLV: '이사회 의사록',
  CpMQ: '대의원회 의사록',
  CpOd: '계약서',
  CkgU: '우리들의 이야기',
};

const PAGE_SIZE = 50;
let allPosts = [];
let currentView = { list: [], page: 1, modalIdx: 0 };

// ── 초기화 ──────────────────────────────────────────────
async function init() {
  try {
    const res = await fetch('data/posts.json');
    allPosts = await res.json();
    allPosts.sort((a, b) => b.date.localeCompare(a.date) || b.num - a.num);
    renderHeader();
    renderTimeline();
    renderBoardGrid();
    setDefaultDates();
  } catch (e) {
    document.getElementById('timelineList').innerHTML =
      '<div class="loading">posts.json 로딩 실패 — 캡처 완료 후 새로고침하세요.</div>';
  }
}

function renderHeader() {
  const total = allPosts.length;
  const boards = Object.keys(BOARDS).length;
  const oldest = allPosts[allPosts.length - 1]?.date ?? '-';
  const newest = allPosts[0]?.date ?? '-';
  document.getElementById('headerMeta').innerHTML =
    `총 ${total.toLocaleString()}개 게시물 캡처 완료<br>${boards}개 게시판 · ${oldest} ~ ${newest}`;
}

function setDefaultDates() {
  const today = new Date().toISOString().slice(0, 10);
  document.getElementById('filterTo').value = today;
}

// ── 탭 전환 ─────────────────────────────────────────────
document.querySelectorAll('.tab').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(s => s.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('tab-' + btn.dataset.tab).classList.add('active');
  });
});

// ── 전체 시간순 뷰 ────────────────────────────────────────
function renderTimeline(page = 1) {
  currentView.list = allPosts;
  currentView.page = page;
  const count = document.getElementById('timelineCount');
  count.textContent = `전체 ${allPosts.length.toLocaleString()}개`;
  renderList('timelineList', 'timelinePaging', allPosts, page, renderTimeline);
}

// ── 게시판 카드 그리드 ────────────────────────────────────
function renderBoardGrid() {
  const grid = document.getElementById('boardGrid');
  grid.innerHTML = Object.entries(BOARDS).map(([id, name]) => {
    const posts = allPosts.filter(p => p.board === id);
    if (!posts.length) return `
      <div class="board-card" onclick="openBoard('${id}','${name}')">
        <h3>${name}</h3>
        <div class="count">0</div>
        <div class="count-label">캡처된 게시물</div>
      </div>`;
    const oldest = posts[posts.length - 1].date;
    const newest = posts[0].date;
    return `
      <div class="board-card" onclick="openBoard('${id}','${name}')">
        <h3>${name}</h3>
        <div class="count">${posts.length.toLocaleString()}</div>
        <div class="count-label">캡처된 게시물</div>
        <div class="date-range">${oldest} ~ ${newest}</div>
      </div>`;
  }).join('');
}

function openBoard(id, name) {
  document.getElementById('boardGrid').style.display = 'none';
  const container = document.getElementById('boardPostsContainer');
  container.style.display = 'block';
  document.getElementById('boardPostsTitle').textContent = name;
  const posts = allPosts.filter(p => p.board === id);
  document.getElementById('boardPostsCount').textContent = `${posts.length.toLocaleString()}개`;
  renderList('boardPostsList', 'boardPaging', posts, 1, (pg) => {
    document.getElementById('boardGrid').style.display = 'none';
    container.style.display = 'block';
    renderList('boardPostsList', 'boardPaging', posts, pg, arguments.callee);
  });
  currentView.list = posts;
}

document.getElementById('backToBoards').addEventListener('click', () => {
  document.getElementById('boardPostsContainer').style.display = 'none';
  document.getElementById('boardGrid').style.display = 'grid';
});

// ── 검색/필터 ─────────────────────────────────────────────
document.getElementById('searchBtn').addEventListener('click', runSearch);
document.getElementById('filterKeyword').addEventListener('keydown', e => {
  if (e.key === 'Enter') runSearch();
});

function runSearch() {
  const from = document.getElementById('filterFrom').value;
  const to = document.getElementById('filterTo').value;
  const board = document.getElementById('filterBoard').value;
  const kw = document.getElementById('filterKeyword').value.trim().toLowerCase();

  const results = allPosts.filter(p => {
    if (from && p.date < from) return false;
    if (to && p.date > to) return false;
    if (board && p.board !== board) return false;
    if (kw && !p.title.toLowerCase().includes(kw) && !(p.author||'').toLowerCase().includes(kw)) return false;
    return true;
  });

  document.getElementById('searchCount').textContent = `검색 결과: ${results.length.toLocaleString()}개`;
  renderList('searchList', 'searchPaging', results, 1, (pg) => {
    renderList('searchList', 'searchPaging', results, pg, arguments.callee);
  });
  currentView.list = results;
}

// ── 공통 목록 렌더링 ─────────────────────────────────────
function renderList(listId, pagingId, posts, page, onPage) {
  const start = (page - 1) * PAGE_SIZE;
  const slice = posts.slice(start, start + PAGE_SIZE);
  const listEl = document.getElementById(listId);

  if (!slice.length) {
    listEl.innerHTML = '<div class="empty-state"><div class="icon">📭</div>게시물이 없습니다.</div>';
    document.getElementById(pagingId).innerHTML = '';
    return;
  }

  listEl.innerHTML = slice.map((p, i) => `
    <div class="post-item" onclick="openModal(${start + i},'${listId}')">
      <span class="post-board-tag">${BOARDS[p.board] || p.board}</span>
      <span class="post-title">${escHtml(p.title)}</span>
      <span class="post-author">${escHtml(p.author || '')}</span>
      <span class="post-date">${p.date}</span>
    </div>`).join('');

  renderPaging(pagingId, posts.length, page, onPage);
}

function renderPaging(pagingId, total, current, onPage) {
  const totalPages = Math.ceil(total / PAGE_SIZE);
  if (totalPages <= 1) { document.getElementById(pagingId).innerHTML = ''; return; }

  const start = Math.max(1, current - 4);
  const end = Math.min(totalPages, current + 4);
  let html = '';
  if (start > 1) html += `<button class="page-btn" onclick="(${onPage.toString()})(1)">«</button>`;
  for (let i = start; i <= end; i++) {
    html += `<button class="page-btn${i === current ? ' active' : ''}" onclick="(${onPage.toString()})(${i})">${i}</button>`;
  }
  if (end < totalPages) html += `<button class="page-btn" onclick="(${onPage.toString()})(${totalPages})">»</button>`;
  document.getElementById(pagingId).innerHTML = html;
}

// ── 모달 글 보기 ─────────────────────────────────────────
function openModal(idx, listId) {
  const post = currentView.list[idx];
  if (!post) return;
  currentView.modalIdx = idx;

  document.getElementById('modalBoardName').textContent = BOARDS[post.board] || post.board;
  document.getElementById('modalTitle').textContent = post.title;
  document.getElementById('modalDate').textContent = post.date;
  document.getElementById('modalAuthor').textContent = '작성자: ' + (post.author || '알 수 없음');
  document.getElementById('modalOrigUrl').href =
    `https://cafe.daum.net/sdw2/${post.board}/${post.num}`;
  document.getElementById('modalFrame').src = `captures/${post.board}/${post.num}.html`;
  document.getElementById('modalIndex').textContent =
    `${idx + 1} / ${currentView.list.length}`;
  document.getElementById('postModal').style.display = 'flex';
  document.body.style.overflow = 'hidden';
}

document.getElementById('modalClose').addEventListener('click', closeModal);
document.getElementById('modalOverlay').addEventListener('click', closeModal);

function closeModal() {
  document.getElementById('postModal').style.display = 'none';
  document.body.style.overflow = '';
}

document.getElementById('modalPrev').addEventListener('click', () => {
  if (currentView.modalIdx > 0) openModal(currentView.modalIdx - 1);
});
document.getElementById('modalNext').addEventListener('click', () => {
  if (currentView.modalIdx < currentView.list.length - 1) openModal(currentView.modalIdx + 1);
});

document.addEventListener('keydown', e => {
  if (document.getElementById('postModal').style.display === 'none') return;
  if (e.key === 'ArrowLeft') document.getElementById('modalPrev').click();
  if (e.key === 'ArrowRight') document.getElementById('modalNext').click();
  if (e.key === 'Escape') closeModal();
});

document.getElementById('modalDownload').addEventListener('click', () => {
  const post = currentView.list[currentView.modalIdx];
  if (!post) return;
  const a = document.createElement('a');
  a.href = `captures/${post.board}/${post.num}.html`;
  a.download = `${post.date}_${post.board}_${post.num}.html`;
  a.click();
});

// ── 유틸 ─────────────────────────────────────────────────
function escHtml(s) {
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// ── 시작 ────────────────────────────────────────────────
init();
