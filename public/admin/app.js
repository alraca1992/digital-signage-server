const API = '/api/admin';
const dropZone = document.getElementById('dropZone');
const fileInput = document.getElementById('fileInput');
const playlistList = document.getElementById('playlistList');
const itemCount = document.getElementById('itemCount');
const emptyMsg = document.getElementById('emptyMsg');
const uploadProgress = document.getElementById('uploadProgress');
const progressBar = document.getElementById('progressBar');
const toastEl = document.getElementById('toast');

// ── Toast ────────────────────────────────────────────────────────────────────

function toast(msg, type = 'success') {
  toastEl.textContent = msg;
  toastEl.className = `toast ${type}`;
  clearTimeout(toastEl._timer);
  toastEl._timer = setTimeout(() => toastEl.classList.add('hidden'), 3000);
}

// ── Cargar playlist ──────────────────────────────────────────────────────────

async function loadPlaylist() {
  try {
    const res = await fetch(`${API}/items`);
    const data = await res.json();
    renderPlaylist(data.items);
    document.getElementById('refreshInterval').value = data.refresh_interval;
  } catch (e) {
    toast('Error cargando playlist', 'error');
  }
}

function renderPlaylist(items) {
  itemCount.textContent = items.length;
  emptyMsg.style.display = items.length ? 'none' : 'block';

  playlistList.innerHTML = items.map(item => `
    <div class="playlist-item" data-id="${item.id}">
      <span class="drag-handle">&#9776;</span>
      ${item.type === 'image'
        ? `<img class="item-thumb" src="${item.url}" alt="">`
        : `<div class="item-thumb-placeholder">&#9654;</div>`
      }
      <div class="item-info">
        <div class="item-name">${item.filename}</div>
        <div class="item-meta">
          <span class="type-badge ${item.type}">${item.type}</span>
          ${item.type === 'image'
            ? `<input class="duration-input" type="number" min="1" value="${item.duration}" 
                 data-id="${item.id}" title="Duracion en segundos">
               <span>seg</span>`
            : `<span>auto</span>`
          }
        </div>
      </div>
      <button class="btn-delete" data-id="${item.id}" title="Eliminar">&#10005;</button>
    </div>
  `).join('');

  initSortable();
  bindEvents();
}

// ── SortableJS ───────────────────────────────────────────────────────────────

function initSortable() {
  if (playlistList._sortable) playlistList._sortable.destroy();
  playlistList._sortable = new Sortable(playlistList, {
    handle: '.drag-handle',
    animation: 150,
    ghostClass: 'sortable-ghost',
    onEnd: async () => {
      const orderedIds = [...playlistList.querySelectorAll('.playlist-item')]
        .map(el => el.dataset.id);
      try {
        await fetch(`${API}/reorder`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ orderedIds }),
        });
        toast('Orden actualizado');
      } catch {
        toast('Error reordenando', 'error');
      }
    },
  });
}

// ── Event bindings ───────────────────────────────────────────────────────────

function bindEvents() {
  // Delete buttons
  playlistList.querySelectorAll('.btn-delete').forEach(btn => {
    btn.onclick = async () => {
      if (!confirm('Eliminar este item?')) return;
      try {
        await fetch(`${API}/items/${btn.dataset.id}`, { method: 'DELETE' });
        toast('Item eliminado');
        loadPlaylist();
      } catch {
        toast('Error eliminando', 'error');
      }
    };
  });

  // Duration inputs
  playlistList.querySelectorAll('.duration-input').forEach(input => {
    let debounce;
    input.addEventListener('input', () => {
      clearTimeout(debounce);
      debounce = setTimeout(async () => {
        const val = parseInt(input.value, 10);
        if (isNaN(val) || val < 1) return;
        try {
          await fetch(`${API}/items/${input.dataset.id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ duration: val }),
          });
        } catch {
          toast('Error actualizando duracion', 'error');
        }
      }, 500);
    });
  });
}

// ── Upload ───────────────────────────────────────────────────────────────────

function uploadFiles(files) {
  const fileList = [...files].filter(f =>
    f.type.startsWith('image/') || f.type.startsWith('video/')
  );
  if (!fileList.length) {
    toast('No hay archivos validos', 'error');
    return;
  }

  let completed = 0;
  uploadProgress.classList.remove('hidden');

  fileList.forEach(file => {
    const formData = new FormData();
    formData.append('file', file);

    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API}/upload`);

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) {
        const pct = Math.round(((completed / fileList.length) + (e.loaded / e.total / fileList.length)) * 100);
        progressBar.style.width = pct + '%';
      }
    };

    xhr.onload = () => {
      completed++;
      if (xhr.status === 201) {
        toast(`Subido: ${file.name}`);
      } else {
        const err = JSON.parse(xhr.responseText);
        toast(err.error || 'Error subiendo', 'error');
      }
      if (completed === fileList.length) {
        setTimeout(() => {
          uploadProgress.classList.add('hidden');
          progressBar.style.width = '0%';
        }, 500);
        loadPlaylist();
      }
    };

    xhr.onerror = () => {
      completed++;
      toast(`Error subiendo ${file.name}`, 'error');
      if (completed === fileList.length) {
        uploadProgress.classList.add('hidden');
        loadPlaylist();
      }
    };

    xhr.send(formData);
  });
}

fileInput.addEventListener('change', () => {
  if (fileInput.files.length) uploadFiles(fileInput.files);
  fileInput.value = '';
});

// Drag & drop
dropZone.addEventListener('dragover', (e) => { e.preventDefault(); dropZone.classList.add('dragover'); });
dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragover'));
dropZone.addEventListener('drop', (e) => {
  e.preventDefault();
  dropZone.classList.remove('dragover');
  uploadFiles(e.dataTransfer.files);
});

// ── Settings modal ───────────────────────────────────────────────────────────

const settingsModal = document.getElementById('settingsModal');
document.getElementById('btnSettings').onclick = () => settingsModal.classList.remove('hidden');
document.getElementById('btnCloseSettings').onclick = () => settingsModal.classList.add('hidden');
settingsModal.onclick = (e) => { if (e.target === settingsModal) settingsModal.classList.add('hidden'); };

document.getElementById('btnSaveSettings').onclick = async () => {
  const val = parseInt(document.getElementById('refreshInterval').value, 10);
  if (isNaN(val) || val < 10) {
    toast('Minimo 10 segundos', 'error');
    return;
  }
  try {
    await fetch(`${API}/settings`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_interval: val }),
    });
    toast('Ajustes guardados');
    settingsModal.classList.add('hidden');
  } catch {
    toast('Error guardando ajustes', 'error');
  }
};

// ── Init ─────────────────────────────────────────────────────────────────────
loadPlaylist();
