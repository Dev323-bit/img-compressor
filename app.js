/**
 * OptiPress — Core Application Script
 * ----------------------------------
 * Runs client-side image compression using HTML5 Canvas API + toBlob()
 * Packages batch images using JSZip
 */

// Application State
let images = [];
let globalSettings = {
  quality: 80,
  format: 'original',
  maxWidth: null,
  maxHeight: null
};

// Queue state
let compressionQueue = [];
let isProcessingQueue = false;
let activeCompareId = null;

// DOM Elements Cache
const dropzone = document.getElementById('dropzone');
const fileInput = document.getElementById('file-input');
const workspace = document.getElementById('workspace');
const queueGrid = document.getElementById('queue-grid');
const toastContainer = document.getElementById('toast-container');

// Global Settings Inputs
const globalQuality = document.getElementById('global-quality');
const globalQualityVal = document.getElementById('global-quality-val');
const globalFormat = document.getElementById('global-format');
const globalMaxWidth = document.getElementById('global-max-width');
const globalMaxHeight = document.getElementById('global-max-height');
const btnApplyAll = document.getElementById('btn-apply-all');
const btnResetAll = document.getElementById('btn-reset-all');
const btnAddMore = document.getElementById('btn-add-more');

// Bottom Action Bar Elements
const bottomBar = document.getElementById('bottom-bar');
const statTotalSavings = document.getElementById('stat-total-savings');
const statCompressedSize = document.getElementById('stat-compressed-size');
const statOriginalSize = document.getElementById('stat-original-size');
const btnClearAll = document.getElementById('btn-clear-all');
const btnDownloadAll = document.getElementById('btn-download-all');

// Comparison Modal Elements
const compareModal = document.getElementById('compare-modal');
const modalFilename = document.getElementById('modal-filename');
const modalInfoBar = document.getElementById('modal-info-bar');
const modalDimensions = document.getElementById('modal-dimensions');
const modalSettings = document.getElementById('modal-settings');
const compareOriginalImg = document.getElementById('compare-original-img');
const compareCompressedImg = document.getElementById('compare-compressed-img');
const compressedWrapper = document.getElementById('compressed-wrapper');
const comparisonDivider = document.getElementById('comparison-divider');
const comparisonSliderInput = document.getElementById('comparison-slider-input');
const comparisonContainer = document.getElementById('comparison-container');
const modalBtnDownload = document.getElementById('modal-btn-download');
const btnCloseModal = document.getElementById('btn-close-modal');

/* ==========================================================================
   Initialization & Event Listeners
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {
  // Initialize Lucide Icons
  lucide.createIcons();

  // File Upload Handlers
  dropzone.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', handleFileSelect);

  // Drag and Drop
  dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.classList.add('dragover');
  });

  dropzone.addEventListener('dragleave', () => {
    dropzone.classList.remove('dragover');
  });

  dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('dragover');
    if (e.dataTransfer.files.length > 0) {
      processFiles(e.dataTransfer.files);
    }
  });

  // Spotlight mouse interaction on Dropzone
  dropzone.addEventListener('mousemove', (e) => {
    const rect = dropzone.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    dropzone.style.setProperty('--x', `${x}px`);
    dropzone.style.setProperty('--y', `${y}px`);
  });

  // Global Settings Controls
  globalQuality.addEventListener('input', (e) => {
    globalQualityVal.textContent = `${e.target.value}%`;
    globalSettings.quality = parseInt(e.target.value);
  });

  globalFormat.addEventListener('change', (e) => {
    globalSettings.format = e.target.value;
  });

  globalMaxWidth.addEventListener('input', (e) => {
    const val = parseInt(e.target.value);
    globalSettings.maxWidth = isNaN(val) ? null : val;
  });

  globalMaxHeight.addEventListener('input', (e) => {
    const val = parseInt(e.target.value);
    globalSettings.maxHeight = isNaN(val) ? null : val;
  });

  // Apply to All & Reset Settings
  btnApplyAll.addEventListener('click', applyGlobalSettingsToAll);
  btnResetAll.addEventListener('click', resetGlobalSettings);
  
  // Add More Files
  btnAddMore.addEventListener('click', () => fileInput.click());

  // Bulk Actions
  btnClearAll.addEventListener('click', clearWorkspace);
  btnDownloadAll.addEventListener('click', downloadAllZip);

  // Modal Events
  btnCloseModal.addEventListener('click', closeCompareModal);
  compareModal.addEventListener('click', (e) => {
    if (e.target === compareModal) closeCompareModal();
  });
  modalBtnDownload.addEventListener('click', () => {
    if (activeCompareId) downloadItem(activeCompareId);
  });

  // Comparison Slider Input Drag Handler
  comparisonSliderInput.addEventListener('input', (e) => {
    updateComparisonSlider(e.target.value);
  });

  // Window Resize syncs compare split size
  window.addEventListener('resize', () => {
    if (compareModal.classList.contains('active')) {
      updateComparisonSlider(comparisonSliderInput.value);
    }
  });
});

/* ==========================================================================
   File Input Processing
   ========================================================================== */

function handleFileSelect(e) {
  if (e.target.files.length > 0) {
    processFiles(e.target.files);
    // Reset file input value so same files can be re-uploaded if cleared
    fileInput.value = '';
  }
}

function processFiles(fileList) {
  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
  let addedCount = 0;

  Array.from(fileList).forEach(file => {
    // Validate file type
    if (!allowedTypes.includes(file.type) && !file.name.match(/\.(jpg|jpeg|png|webp)$/i)) {
      showToast(`Skipped "${file.name}": Unsupported format.`, 'warning');
      return;
    }

    const id = 'img_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
    
    // Create new image object in state
    const imgObject = {
      id,
      file,
      name: file.name,
      originalSize: file.size,
      originalWidth: 0,
      originalHeight: 0,
      previewUrl: URL.createObjectURL(file),
      status: 'idle',
      progress: 0,
      // Default configurations
      quality: globalSettings.quality,
      format: globalSettings.format,
      maxWidth: globalSettings.maxWidth,
      maxHeight: globalSettings.maxHeight,
      compressedSize: 0,
      compressedWidth: 0,
      compressedHeight: 0,
      compressedBlob: null,
      compressedUrl: null,
      error: null
    };

    images.push(imgObject);
    addedCount++;

    // Add card component to DOM
    const cardDOM = createCardDOM(imgObject);
    queueGrid.appendChild(cardDOM);

    // Queue compression for this item
    triggerCompression(id);
  });

  if (addedCount > 0) {
    showToast(`Added ${addedCount} image(s) to queue.`);
    updateSummaryStats();
  }
}

/* ==========================================================================
   DOM Node Generation
   ========================================================================== */

function createCardDOM(item) {
  const card = document.createElement('div');
  card.className = 'queue-card';
  card.setAttribute('data-id', item.id);
  
  card.innerHTML = `
    <!-- Thumbnail -->
    <div class="card-thumb-col">
      <img src="${item.previewUrl}" class="card-thumbnail" alt="${item.name}">
    </div>

    <!-- Info Column -->
    <div class="card-info-col">
      <div class="file-title-row">
        <span class="filename" title="${item.name}">${item.name}</span>
        <span class="format-pill">${getFileExtension(item.name)}</span>
      </div>
      <div class="file-sizes">
        <span class="orig-size">${formatBytes(item.originalSize)}</span>
        <span class="text-muted">• Loading...</span>
      </div>
      <div class="warning-container"></div>
    </div>

    <!-- Local Controls -->
    <div class="card-controls-col">
      <div class="card-control-row">
        <label>Quality</label>
        <span class="badge-value card-quality-val">${item.quality}%</span>
      </div>
      <input type="range" class="range-slider card-quality-slider" min="5" max="100" value="${item.quality}">
      
      <div class="card-control-row" style="margin-top: 4px;">
        <label>Format</label>
        <div class="select-wrapper" style="width: 100px;">
          <select class="card-select-sm card-format-select">
            <option value="original" ${item.format === 'original' ? 'selected' : ''}>Original</option>
            <option value="webp" ${item.format === 'webp' ? 'selected' : ''}>WEBP</option>
            <option value="jpeg" ${item.format === 'jpeg' ? 'selected' : ''}>JPEG</option>
            <option value="png" ${item.format === 'png' ? 'selected' : ''}>PNG</option>
          </select>
        </div>
      </div>
    </div>

    <!-- Status & Operations -->
    <div class="card-actions-col">
      <div class="card-status-area">
        <span class="status-indicator text-muted">
          <span>Pending</span>
        </span>
      </div>
      <button class="btn-card-action btn-compare-item hidden">
        <i data-lucide="eye"></i> Compare
      </button>
      <button class="btn-card-action btn-download-item hidden">
        <i data-lucide="download"></i> Download
      </button>
    </div>

    <!-- Card Delete Cross -->
    <button class="btn-card-remove" title="Remove image">
      <i data-lucide="x"></i>
    </button>
  `;

  // Bind local event handlers
  const qualitySlider = card.querySelector('.card-quality-slider');
  const formatSelect = card.querySelector('.card-format-select');
  const compareBtn = card.querySelector('.btn-compare-item');
  const downloadBtn = card.querySelector('.btn-download-item');
  const removeBtn = card.querySelector('.btn-card-remove');

  // Local quality update (Debounced)
  let debounceTimeout;
  qualitySlider.addEventListener('input', (e) => {
    const val = parseInt(e.target.value);
    card.querySelector('.card-quality-val').textContent = `${val}%`;
    
    // Real-time quality advisory warnings
    updateLocalWarnings(card, val, formatSelect.value, item.file.type);

    clearTimeout(debounceTimeout);
    debounceTimeout = setTimeout(() => {
      item.quality = val;
      triggerCompression(item.id);
    }, 200); // 200ms debounce
  });

  // Local format conversion change
  formatSelect.addEventListener('change', (e) => {
    item.format = e.target.value;
    updateLocalWarnings(card, parseInt(qualitySlider.value), e.target.value, item.file.type);
    triggerCompression(item.id);
  });

  // Action buttons
  compareBtn.addEventListener('click', () => openCompareModal(item.id));
  downloadBtn.addEventListener('click', () => downloadItem(item.id));
  removeBtn.addEventListener('click', () => removeImage(item.id));

  // Run initial warnings check
  updateLocalWarnings(card, item.quality, item.format, item.file.type);

  // Render initial icons
  lucide.createIcons({ node: card });

  return card;
}

/* ==========================================================================
   Warnings advisory helpers
   ========================================================================== */

function updateLocalWarnings(cardDOM, quality, targetFormat, originalMimeType) {
  const warningContainer = cardDOM.querySelector('.warning-container');
  if (!warningContainer) return;

  let warningHtml = '';

  const isPngOutput = (targetFormat === 'png') || (targetFormat === 'original' && originalMimeType === 'image/png');

  if (quality < 35 && !isPngOutput) {
    warningHtml = `
      <div class="agg-warning">
        <i data-lucide="alert-triangle"></i>
        <span>Aggressive quality may blur details</span>
      </div>
    `;
  } else if (isPngOutput) {
    warningHtml = `
      <div class="agg-warning" style="color: var(--text-muted);">
        <i data-lucide="info"></i>
        <span>PNG is lossless. Quality limits ignored.</span>
      </div>
    `;
  }

  warningContainer.innerHTML = warningHtml;
  lucide.createIcons({ node: warningContainer });
}

/* ==========================================================================
   Sequential Queue Compression System
   ========================================================================== */

function triggerCompression(id) {
  if (!compressionQueue.includes(id)) {
    compressionQueue.push(id);
  }
  processQueue();
}

async function processQueue() {
  if (isProcessingQueue || compressionQueue.length === 0) return;
  isProcessingQueue = true;

  const id = compressionQueue.shift();
  const item = images.find(img => img.id === id);

  if (item) {
    item.status = 'processing';
    item.progress = 20;
    updateCardUI(id);

    try {
      await compressImage(item);
      item.status = 'done';
      item.progress = 100;
    } catch (err) {
      console.error('Compression error:', err);
      item.status = 'error';
      item.error = err.message || 'Compression failed';
    }

    updateCardUI(id);
    updateSummaryStats();
  }

  isProcessingQueue = false;
  // Chain processing the next item
  processQueue();
}

/**
 * Perform Canvas rendering in separate frame boundaries
 */
function compressImage(item) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.src = item.previewUrl;

    img.onload = () => {
      // Record original properties
      if (!item.originalWidth) {
        item.originalWidth = img.naturalWidth;
        item.originalHeight = img.naturalHeight;
      }

      // Read resizing constraints
      let targetWidth = img.naturalWidth;
      let targetHeight = img.naturalHeight;
      const aspectRatio = img.naturalWidth / img.naturalHeight;

      const maxWidth = item.maxWidth || globalSettings.maxWidth;
      const maxHeight = item.maxHeight || globalSettings.maxHeight;

      if (maxWidth && targetWidth > maxWidth) {
        targetWidth = maxWidth;
        targetHeight = Math.round(targetWidth / aspectRatio);
      }

      if (maxHeight && targetHeight > maxHeight) {
        targetHeight = maxHeight;
        targetWidth = Math.round(targetHeight * aspectRatio);
      }

      targetWidth = Math.max(1, targetWidth);
      targetHeight = Math.max(1, targetHeight);

      // Render image on canvas
      const canvas = document.createElement('canvas');
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

      // Determine correct mimeType
      let mimeType = item.file.type;
      if (item.format === 'webp') {
        mimeType = 'image/webp';
      } else if (item.format === 'jpeg') {
        mimeType = 'image/jpeg';
      } else if (item.format === 'png') {
        mimeType = 'image/png';
      }

      const qualityVal = item.quality / 100;

      // Extract canvas to blob asynchronously
      canvas.toBlob((blob) => {
        if (!blob) {
          reject(new Error('Canvas export failed'));
          return;
        }

        // Cleanup previous compressed url to prevent leaks
        if (item.compressedUrl) {
          URL.revokeObjectURL(item.compressedUrl);
        }

        item.compressedBlob = blob;
        item.compressedSize = blob.size;
        item.compressedWidth = targetWidth;
        item.compressedHeight = targetHeight;
        item.compressedUrl = URL.createObjectURL(blob);
        resolve();
      }, mimeType, qualityVal);
    };

    img.onerror = () => {
      reject(new Error('Failed to load image file source.'));
    };
  });
}

/* ==========================================================================
   UI Updates (Per Card)
   ========================================================================== */

function updateCardUI(id) {
  const cardEl = document.querySelector(`.queue-card[data-id="${id}"]`);
  if (!cardEl) return;

  const item = images.find(img => img.id === id);
  if (!item) return;

  // Update progress bar
  cardEl.style.setProperty('--progress-pct', `${item.progress}%`);

  // Update Status Area
  const statusArea = cardEl.querySelector('.card-status-area');
  if (statusArea) {
    if (item.status === 'processing') {
      statusArea.innerHTML = `
        <span class="status-indicator status-loading">
          <i data-lucide="loader-2" class="spinner"></i>
          <span>Compressing...</span>
        </span>
      `;
    } else if (item.status === 'done') {
      statusArea.innerHTML = `
        <span class="status-indicator status-success">
          <i data-lucide="check-circle-2"></i>
          <span>Ready</span>
        </span>
      `;
    } else if (item.status === 'error') {
      statusArea.innerHTML = `
        <span class="status-indicator status-error">
          <i data-lucide="alert-circle"></i>
          <span>Failed</span>
        </span>
      `;
    } else {
      statusArea.innerHTML = `
        <span class="status-indicator text-muted">
          <span>Pending</span>
        </span>
      `;
    }
  }

  // Update sizes & savings
  const sizeInfo = cardEl.querySelector('.file-sizes');
  if (sizeInfo) {
    if (item.status === 'done' && item.compressedSize) {
      const savings = Math.round((1 - item.compressedSize / item.originalSize) * 100);
      const savingsClass = savings >= 0 ? 'savings-pct' : 'savings-pct danger-bg'; // handle edge cases of expansion
      const savingsText = savings >= 0 ? `-${savings}%` : `+${Math.abs(savings)}%`;
      
      sizeInfo.innerHTML = `
        <span class="orig-size">${formatBytes(item.originalSize)}</span>
        <i data-lucide="arrow-right" style="width: 14px; height: 14px; margin: 0 4px; color: var(--text-muted);"></i>
        <span class="new-size">${formatBytes(item.compressedSize)}</span>
        <span class="${savingsClass}">${savingsText}</span>
      `;
    } else if (item.status === 'error') {
      sizeInfo.innerHTML = `<span class="status-error" style="color: var(--danger); font-size:12px;">${item.error || 'Failed'}</span>`;
    } else {
      sizeInfo.innerHTML = `
        <span class="orig-size">${formatBytes(item.originalSize)}</span>
        <span class="text-muted">• Processing...</span>
      `;
    }
  }

  // Toggle Action Buttons visibility
  const compareBtn = cardEl.querySelector('.btn-compare-item');
  const downloadBtn = cardEl.querySelector('.btn-download-item');
  
  if (item.status === 'done') {
    compareBtn.classList.remove('hidden');
    downloadBtn.classList.remove('hidden');
  } else {
    compareBtn.classList.add('hidden');
    downloadBtn.classList.add('hidden');
  }

  // Sync Lucide Icon elements inside card
  lucide.createIcons({ node: cardEl });
}

/* ==========================================================================
   Global Controls Actions
   ========================================================================== */

function applyGlobalSettingsToAll() {
  if (images.length === 0) {
    showToast('Add some images first.', 'warning');
    return;
  }

  images.forEach(item => {
    item.quality = globalSettings.quality;
    item.format = globalSettings.format;
    item.maxWidth = globalSettings.maxWidth;
    item.maxHeight = globalSettings.maxHeight;

    // Sync elements on the DOM card
    const cardEl = document.querySelector(`.queue-card[data-id="${item.id}"]`);
    if (cardEl) {
      cardEl.querySelector('.card-quality-slider').value = item.quality;
      cardEl.querySelector('.card-format-select').value = item.format;
      cardEl.querySelector('.card-quality-val').textContent = `${item.quality}%`;
      
      updateLocalWarnings(cardEl, item.quality, item.format, item.file.type);
    }

    // Force compress again with new configs
    triggerCompression(item.id);
  });

  showToast('Applied global settings to all images.');
}

function resetGlobalSettings() {
  globalSettings = {
    quality: 80,
    format: 'original',
    maxWidth: null,
    maxHeight: null
  };

  // Reset inputs
  globalQuality.value = 80;
  globalQualityVal.textContent = '80%';
  globalFormat.value = 'original';
  globalMaxWidth.value = '';
  globalMaxHeight.value = '';

  showToast('Settings reset to defaults.', 'info');
}

/* ==========================================================================
   Global Summary Stats Calculation
   ========================================================================== */

function updateSummaryStats() {
  const totalCount = images.length;
  
  if (totalCount === 0) {
    workspace.classList.add('hidden');
    bottomBar.classList.add('hidden');
    dropzone.classList.remove('hidden');
    return;
  }

  // Adjust display states
  workspace.classList.remove('hidden');
  bottomBar.classList.remove('hidden');
  dropzone.classList.add('hidden');

  let totalOriginal = 0;
  let totalCompressed = 0;

  images.forEach(item => {
    totalOriginal += item.originalSize;
    if (item.status === 'done' && item.compressedSize) {
      totalCompressed += item.compressedSize;
    } else {
      totalCompressed += item.originalSize; // fallback till done
    }
  });

  const totalSaved = totalOriginal - totalCompressed;
  const savingsPct = totalOriginal > 0 ? Math.round((totalSaved / totalOriginal) * 100) : 0;

  statOriginalSize.textContent = formatBytes(totalOriginal);
  statCompressedSize.textContent = formatBytes(totalCompressed);
  
  if (savingsPct >= 0) {
    statTotalSavings.textContent = `${savingsPct}%`;
    statTotalSavings.className = 'stat-val gradient-text';
  } else {
    // If output files became larger
    statTotalSavings.textContent = `+${Math.abs(savingsPct)}%`;
    statTotalSavings.className = 'stat-val status-error';
  }
}

/* ==========================================================================
   Individual Actions
   ========================================================================== */

function removeImage(id) {
  const index = images.findIndex(img => img.id === id);
  if (index === -1) return;

  const item = images[index];

  // Revoke resource URL memories
  URL.revokeObjectURL(item.previewUrl);
  if (item.compressedUrl) {
    URL.revokeObjectURL(item.compressedUrl);
  }

  // Remove from DOM
  const cardEl = document.querySelector(`.queue-card[data-id="${id}"]`);
  if (cardEl) {
    cardEl.style.opacity = '0';
    cardEl.style.transform = 'translateY(10px)';
    setTimeout(() => cardEl.remove(), 250);
  }

  // Remove from queue if pending
  compressionQueue = compressionQueue.filter(qId => qId !== id);

  // Remove from array
  images.splice(index, 1);

  showToast(`Removed "${item.name}".`, 'info');
  
  setTimeout(() => {
    updateSummaryStats();
  }, 260);
}

function clearWorkspace() {
  if (images.length === 0) return;

  if (confirm('Are you sure you want to clear all images?')) {
    images.forEach(item => {
      URL.revokeObjectURL(item.previewUrl);
      if (item.compressedUrl) URL.revokeObjectURL(item.compressedUrl);
    });

    images = [];
    compressionQueue = [];
    queueGrid.innerHTML = '';
    
    showToast('Workspace cleared.', 'info');
    updateSummaryStats();
  }
}

function downloadItem(id) {
  const item = images.find(img => img.id === id);
  if (!item || !item.compressedBlob) return;

  const a = document.createElement('a');
  a.href = item.compressedUrl;

  const ext = getOutputExtension(item.name, item.format);
  const baseName = item.name.substring(0, item.name.lastIndexOf('.')) || item.name;
  
  a.download = `${baseName}_optimized.${ext}`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);

  showToast(`Downloaded optimized ${getFileExtension(item.name).toUpperCase()}.`);
}

/* ==========================================================================
   ZIP Generation & Downloads
   ========================================================================== */

function downloadAllZip() {
  const readyImages = images.filter(img => img.status === 'done' && img.compressedBlob);

  if (readyImages.length === 0) {
    showToast('No successfully compressed images are ready.', 'warning');
    return;
  }

  // Disable download button and show spinner
  const originalContent = btnDownloadAll.innerHTML;
  btnDownloadAll.disabled = true;
  btnDownloadAll.innerHTML = `<i data-lucide="loader-2" class="spinner"></i> Packaging ZIP...`;
  lucide.createIcons({ node: btnDownloadAll });

  const zip = new JSZip();

  readyImages.forEach(item => {
    const ext = getOutputExtension(item.name, item.format);
    const baseName = item.name.substring(0, item.name.lastIndexOf('.')) || item.name;
    const fileName = `${baseName}_optimized.${ext}`;
    
    zip.file(fileName, item.compressedBlob);
  });

  zip.generateAsync({ type: 'blob' })
    .then(blob => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `optipress_archive_${Date.now()}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);

      // Reset Button State
      btnDownloadAll.disabled = false;
      btnDownloadAll.innerHTML = originalContent;
      lucide.createIcons({ node: btnDownloadAll });

      showToast(`ZIP package downloaded containing ${readyImages.length} images.`);
    })
    .catch(err => {
      console.error(err);
      btnDownloadAll.disabled = false;
      btnDownloadAll.innerHTML = originalContent;
      lucide.createIcons({ node: btnDownloadAll });
      showToast('Failed to create ZIP package.', 'danger');
    });
}

/* ==========================================================================
   Image Comparison Slider Modal Engine
   ========================================================================== */

function openCompareModal(id) {
  const item = images.find(img => img.id === id);
  if (!item || item.status !== 'done') return;

  activeCompareId = id;

  modalFilename.textContent = item.name;
  
  const savings = Math.round((1 - item.compressedSize / item.originalSize) * 100);
  const savingsText = savings >= 0 ? `Saved ${savings}%` : `Size grew by +${Math.abs(savings)}%`;
  modalInfoBar.textContent = `Original: ${formatBytes(item.originalSize)} | Compressed: ${formatBytes(item.compressedSize)} (${savingsText})`;
  
  modalDimensions.textContent = `${item.originalWidth} × ${item.originalHeight} px → ${item.compressedWidth} × ${item.compressedHeight} px`;

  const formatName = item.format === 'original' ? getFileExtension(item.name).toUpperCase() : item.format.toUpperCase();
  modalSettings.textContent = `${item.quality}% Quality (${formatName})`;

  // Bind image sources
  compareOriginalImg.src = item.previewUrl;
  compareCompressedImg.src = item.compressedUrl;

  // Initialize Split position (50%)
  comparisonSliderInput.value = 50;

  compareModal.classList.add('active');

  // Trigger alignment layout ticks
  setTimeout(() => {
    updateComparisonSlider(50);
  }, 100);
}

function updateComparisonSlider(value) {
  if (!compareModal.classList.contains('active')) return;

  const containerWidth = comparisonContainer.offsetWidth;
  
  // Keep overlay image width fixed to container width so it aligns with background original
  compareCompressedImg.style.width = `${containerWidth}px`;
  
  // Clip parent wrapper width based on slider percentage
  compressedWrapper.style.width = `${value}%`;
  
  // Position Divider line
  comparisonDivider.style.left = `${value}%`;
}

function closeCompareModal() {
  compareModal.classList.remove('active');
  activeCompareId = null;

  // Clean sources to save system memory
  compareOriginalImg.src = '';
  compareCompressedImg.src = '';
}

/* ==========================================================================
   Utility Functions
   ========================================================================== */

function formatBytes(bytes, decimals = 1) {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
}

function getFileExtension(filename) {
  return filename.split('.').pop().toLowerCase();
}

function getOutputExtension(filename, formatSetting) {
  if (formatSetting === 'original') {
    return getFileExtension(filename);
  }
  if (formatSetting === 'jpeg') {
    return 'jpg';
  }
  return formatSetting; // webp or png matches exactly
}

function showToast(message, type = 'success') {
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;

  let iconName = 'check-circle';
  if (type === 'warning') iconName = 'alert-triangle';
  if (type === 'danger') iconName = 'x-circle';
  if (type === 'info') iconName = 'info';

  toast.innerHTML = `
    <i data-lucide="${iconName}"></i>
    <span>${message}</span>
  `;

  toastContainer.appendChild(toast);
  lucide.createIcons({ node: toast });

  // Fade out and remove
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(50px)';
    toast.style.transition = 'all 0.5s ease';
    setTimeout(() => toast.remove(), 500);
  }, 4000);
}
