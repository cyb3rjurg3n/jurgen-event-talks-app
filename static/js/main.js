document.addEventListener('DOMContentLoaded', () => {
    // State Variables
    let notesData = [];
    let activeFilter = 'all';
    let searchQuery = '';
    let selectedNote = null;

    // DOM Elements
    const refreshBtn = document.getElementById('refreshBtn');
    const refreshIcon = document.getElementById('refreshIcon');
    const exportCsvBtn = document.getElementById('exportCsvBtn');
    const syncStatus = document.getElementById('syncStatus');
    const statusText = syncStatus.querySelector('.status-text');
    const statusIndicator = syncStatus.querySelector('.status-indicator');
    
    const statsBar = document.getElementById('statsBar');
    const countFeatures = document.getElementById('countFeatures');
    const countChanges = document.getElementById('countChanges');
    const countOthers = document.getElementById('countOthers');
    const countTotal = document.getElementById('countTotal');

    const searchInput = document.getElementById('searchInput');
    const searchClearBtn = document.getElementById('searchClearBtn');
    const filterPills = document.getElementById('filterPills');

    const notesGrid = document.getElementById('notesGrid');
    const skeletonContainer = document.getElementById('skeletonContainer');
    const errorContainer = document.getElementById('errorContainer');
    const errorMessage = document.getElementById('errorMessage');
    const errorRetryBtn = document.getElementById('errorRetryBtn');
    const emptyContainer = document.getElementById('emptyContainer');
    const clearFiltersBtn = document.getElementById('clearFiltersBtn');

    // Modal Elements
    const tweetModal = document.getElementById('tweetModal');
    const tweetTextArea = document.getElementById('tweetTextArea');
    const charCounter = document.getElementById('charCounter');
    const charProgress = document.getElementById('charProgress');
    const modalCloseBtn = document.getElementById('modalCloseBtn');
    const copyTweetBtn = document.getElementById('copyTweetBtn');
    const copyIcon = document.getElementById('copyIcon');
    const copyBtnText = document.getElementById('copyBtnText');
    const sendTweetBtn = document.getElementById('sendTweetBtn');
    const tweetPreviewTime = document.getElementById('tweetPreviewTime');

    // Toast Container
    const toastContainer = document.getElementById('toastContainer');

    /* --- API Fetch Logic --- */
    async function fetchNotes(forceRefresh = false) {
        setLoadingState(true);
        updateSyncStatus('syncing', 'Fetching updates...');

        try {
            const url = `/api/notes${forceRefresh ? '?refresh=true' : ''}`;
            const response = await fetch(url);
            
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            
            const result = await response.json();
            
            if (result.status === 'error') {
                throw new Error(result.error || 'Unknown error occurred.');
            }

            notesData = result.data || [];
            
            // Update UI with data
            renderNotes();
            updateStats();
            setLoadingState(false);
            
            // Format cache/sync time
            const syncTime = new Date(result.timestamp * 1000);
            const timeString = syncTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
            
            if (result.source === 'cache') {
                updateSyncStatus('active', `Last synced: ${timeString} (Cached)`);
            } else if (result.source === 'expired_cache_fallback') {
                updateSyncStatus('warning', `Network failed. Loaded: ${timeString}`);
                showToast('Network request failed. Loaded cached data.', 'error');
            } else {
                updateSyncStatus('active', `Synced: ${timeString}`);
                if (forceRefresh) {
                    showToast('Successfully refreshed release notes.', 'success');
                }
            }
            
        } catch (error) {
            console.error('Fetch error:', error);
            setLoadingState(false);
            setErrorState(true, error.message);
            updateSyncStatus('error', 'Sync failed');
            showToast('Failed to fetch release notes.', 'error');
        }
    }

    /* --- UI State Helpers --- */
    function setLoadingState(isLoading) {
        if (isLoading) {
            skeletonContainer.style.display = 'flex';
            notesGrid.style.display = 'none';
            errorContainer.style.display = 'none';
            emptyContainer.style.display = 'none';
            exportCsvBtn.style.display = 'none';
            
            refreshBtn.disabled = true;
            refreshIcon.classList.add('spinning');
        } else {
            skeletonContainer.style.display = 'none';
            refreshBtn.disabled = false;
            refreshIcon.classList.remove('spinning');
            if (notesData.length > 0) {
                exportCsvBtn.style.display = 'inline-flex';
            }
        }
    }

    function setErrorState(isError, message = '') {
        if (isError) {
            skeletonContainer.style.display = 'none';
            notesGrid.style.display = 'none';
            emptyContainer.style.display = 'none';
            errorContainer.style.display = 'flex';
            
            errorMessage.textContent = message || 'Could not fetch release notes. Please try again.';
        } else {
            errorContainer.style.display = 'none';
        }
    }

    function updateSyncStatus(state, message) {
        statusText.textContent = message;
        statusIndicator.className = 'status-indicator'; // clear classes
        
        if (state === 'syncing') {
            statusIndicator.classList.add('syncing');
        } else if (state === 'error') {
            statusIndicator.classList.add('error');
        } else if (state === 'warning') {
            statusIndicator.classList.add('syncing'); // pulse amber
        } else {
            // normal active
        }
    }

    /* --- Statistics Handler --- */
    function updateStats() {
        if (notesData.length === 0) {
            statsBar.style.display = 'none';
            return;
        }

        let features = 0;
        let changes = 0;
        let others = 0;

        notesData.forEach(note => {
            const type = note.type.toLowerCase();
            if (type === 'feature') {
                features++;
            } else if (type === 'change') {
                changes++;
            } else {
                others++;
            }
        });

        countFeatures.textContent = features;
        countChanges.textContent = changes;
        countOthers.textContent = others;
        countTotal.textContent = notesData.length;

        statsBar.style.display = 'grid';
    }

    /* --- Filter Pill Categorizer --- */
    function getNormalizedCategory(type) {
        const t = type.toLowerCase();
        if (t === 'feature') return 'feature';
        if (t === 'change') return 'change';
        if (t === 'deprecation' || t === 'deprecated') return 'deprecation';
        return 'other';
    }

    /* --- Render Grid Cards --- */
    function renderNotes() {
        notesGrid.innerHTML = '';
        
        // Filter and Search logic
        const filtered = notesData.filter(note => {
            const category = getNormalizedCategory(note.type);
            const matchesFilter = activeFilter === 'all' || category === activeFilter;
            
            const term = searchQuery.toLowerCase();
            const matchesSearch = !searchQuery || 
                note.type.toLowerCase().includes(term) || 
                note.date.toLowerCase().includes(term) || 
                note.content_text.toLowerCase().includes(term);
                
            return matchesFilter && matchesSearch;
        });

        if (filtered.length === 0) {
            notesGrid.style.display = 'none';
            emptyContainer.style.display = 'flex';
            return;
        }

        emptyContainer.style.display = 'none';
        notesGrid.style.display = 'grid';

        filtered.forEach(note => {
            const category = getNormalizedCategory(note.type);
            const card = document.createElement('article');
            card.className = `note-card ${category}`;
            
            // Icon mapping for badge
            let badgeIcon = 'fa-info-circle';
            if (category === 'feature') badgeIcon = 'fa-star';
            if (category === 'change') badgeIcon = 'fa-wrench';
            if (category === 'deprecation') badgeIcon = 'fa-triangle-exclamation';

            card.innerHTML = `
                <div class="note-header">
                    <div class="note-meta">
                        <span class="note-badge">
                            <i class="fa-solid ${badgeIcon}"></i>
                            ${note.type}
                        </span>
                        <time class="note-date" datetime="${note.raw_date}">
                            <i class="fa-regular fa-calendar-days"></i>
                            ${note.date}
                        </time>
                    </div>
                </div>
                <div class="note-body">
                    ${note.content_html}
                </div>
                <div class="note-footer">
                    <a href="${note.link}" target="_blank" rel="noopener noreferrer" class="note-link-btn">
                        <span>Official Docs</span>
                        <i class="fa-solid fa-arrow-up-right-from-square"></i>
                    </a>
                    <button class="btn btn-secondary btn-sm card-copy-btn" style="margin-left: auto;">
                        <i class="fa-solid fa-copy"></i>
                        <span>Copy</span>
                    </button>
                    <button class="btn btn-twitter btn-sm card-tweet-btn">
                        <i class="fa-brands fa-x-twitter"></i>
                        <span>Tweet Update</span>
                    </button>
                </div>
            `;

            // Event listener for the card copy button
            const copyBtn = card.querySelector('.card-copy-btn');
            copyBtn.addEventListener('click', () => {
                const textToCopy = `[BigQuery ${note.type}] (${note.date})\n\n${note.content_text}\n\nLink: ${note.link}`;
                navigator.clipboard.writeText(textToCopy).then(() => {
                    const icon = copyBtn.querySelector('i');
                    const text = copyBtn.querySelector('span');
                    icon.className = 'fa-solid fa-check';
                    text.textContent = 'Copied!';
                    showToast('Update details copied to clipboard.', 'success');
                    
                    setTimeout(() => {
                        icon.className = 'fa-solid fa-copy';
                        text.textContent = 'Copy';
                    }, 2000);
                }).catch(err => {
                    console.error('Could not copy card text: ', err);
                    showToast('Failed to copy. Try selecting manually.', 'error');
                });
            });

            // Event listener for the card tweet button
            const tweetBtn = card.querySelector('.card-tweet-btn');
            tweetBtn.addEventListener('click', () => openTweetModal(note));

            notesGrid.appendChild(card);
        });
    }

    /* --- Twitter Modal Composer --- */
    function openTweetModal(note) {
        selectedNote = note;
        
        // Define metadata segments
        const tag = `[BigQuery ${note.type}]`;
        const date = `(${note.date})`;
        const hashtags = `#BigQuery #GoogleCloud`;
        const link = note.link;
        
        // Accurate character budgeting
        // Twitter counts any URL (regardless of length) as 23 characters.
        // Formula: Max body text length = 280 - tag.length - date.length - 23 (url budget) - hashtags.length - spacing
        const metaLength = tag.length + date.length + 23 + hashtags.length + 8; // 8 is for newlines/spacing
        const maxContentLen = 280 - metaLength;
        
        let contentText = note.content_text;
        
        // Clean up quotes and double spaces in content
        contentText = contentText.replace(/"/g, "'");
        
        // Truncate content text if it exceeds max allowable length for draft
        if (contentText.length > maxContentLen) {
            contentText = contentText.substring(0, maxContentLen - 3) + '...';
        }
        
        // Compose Draft Text
        const draftText = `${tag} ${date}\n\n${contentText}\n\n${link} ${hashtags}`;
        
        tweetTextArea.value = draftText;
        tweetPreviewTime.textContent = 'Just now';
        
        // Update character counts and progress
        updateCharCount();
        
        // Show modal
        tweetModal.style.display = 'flex';
        document.body.style.overflow = 'hidden'; // Lock background scroll
        
        // Reset copy button state
        copyBtnText.textContent = 'Copy Text';
        copyIcon.className = 'fa-solid fa-copy btn-icon';
        
        // Focus textarea
        tweetTextArea.focus();
        // Place cursor at the start of the editable summary portion if possible, or just standard select
        tweetTextArea.setSelectionRange(0, 0);
    }

    function closeTweetModal() {
        tweetModal.style.display = 'none';
        document.body.style.overflow = ''; // Restore background scroll
        selectedNote = null;
    }

    // Twitter-accurate Character Count Helper
    function getTwitterLength(text) {
        // Twitter replaces links matching standard URI schemes with t.co links, which count as 23 characters.
        const urlRegex = /https?:\/\/[^\s]+/g;
        let tempText = text;
        
        // Count how many links there are
        const links = text.match(urlRegex) || [];
        
        // Remove links from temporary text
        tempText = tempText.replace(urlRegex, '');
        
        // Character length = text without links + (23 * number of links)
        return tempText.length + (links.length * 23);
    }

    function updateCharCount() {
        const text = tweetTextArea.value;
        const charCount = getTwitterLength(text);
        
        charCounter.textContent = `${charCount} / 280`;
        
        // Calculate progress percentage
        const percent = Math.min((charCount / 280) * 100, 100);
        charProgress.style.width = `${percent}%`;
        
        // Class color logic
        charCounter.className = 'char-count-status';
        charProgress.className = 'char-progress-fill';
        
        if (charCount > 280) {
            charCounter.classList.add('danger');
            charProgress.classList.add('danger');
            sendTweetBtn.disabled = true;
        } else if (charCount >= 250) {
            charCounter.classList.add('warning');
            charProgress.classList.add('warning');
            sendTweetBtn.disabled = false;
        } else {
            sendTweetBtn.disabled = false;
        }
    }

    /* --- Copy to Clipboard --- */
    function copyTweetContent() {
        const text = tweetTextArea.value;
        
        navigator.clipboard.writeText(text).then(() => {
            // Show feedback on button
            copyBtnText.textContent = 'Copied!';
            copyIcon.className = 'fa-solid fa-check btn-icon';
            showToast('Tweet content copied to clipboard.', 'success');
            
            setTimeout(() => {
                copyBtnText.textContent = 'Copy Text';
                copyIcon.className = 'fa-solid fa-copy btn-icon';
            }, 2500);
        }).catch(err => {
            console.error('Could not copy text: ', err);
            showToast('Failed to copy text. Please select and copy manually.', 'error');
        });
    }

    /* --- Send Intent to Twitter --- */
    function tweetNow() {
        const text = tweetTextArea.value;
        if (getTwitterLength(text) > 280) {
            showToast('Tweet exceeds X (Twitter) character limit.', 'error');
            return;
        }
        
        const twitterIntentUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
        window.open(twitterIntentUrl, '_blank', 'noopener,noreferrer');
        
        closeTweetModal();
        showToast('Redirected to Twitter/X to share!', 'success');
    }

    /* --- Toast Notifications System --- */
    function showToast(message, type = 'success') {
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        
        let icon = 'fa-circle-check';
        if (type === 'error') icon = 'fa-circle-exclamation';
        
        toast.innerHTML = `
            <i class="fa-solid ${icon} toast-icon"></i>
            <span class="toast-msg">${message}</span>
        `;
        
        toastContainer.appendChild(toast);
        
        // Remove toast after animation finishes
        setTimeout(() => {
            toast.classList.add('hide');
            toast.addEventListener('animationend', () => {
                toast.remove();
            });
        }, 4000);
    }

    /* --- CSV Export Logic --- */
    function exportToCSV() {
        const filtered = notesData.filter(note => {
            const category = getNormalizedCategory(note.type);
            const matchesFilter = activeFilter === 'all' || category === activeFilter;
            const term = searchQuery.toLowerCase();
            const matchesSearch = !searchQuery || 
                note.type.toLowerCase().includes(term) || 
                note.date.toLowerCase().includes(term) || 
                note.content_text.toLowerCase().includes(term);
            return matchesFilter && matchesSearch;
        });
        
        if (filtered.length === 0) {
            showToast('No notes available to export.', 'error');
            return;
        }

        const headers = ['Date', 'Type', 'Link', 'Description'];
        const csvRows = [headers.map(h => `"${h}"`).join(",")];

        filtered.forEach(note => {
            const row = [
                note.date,
                note.type,
                note.link,
                note.content_text.replace(/"/g, '""')
            ];
            csvRows.push(row.map(val => `"${val}"`).join(","));
        });

        const csvString = csvRows.join("\n");
        const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        
        const link = document.createElement("a");
        link.setAttribute("href", url);
        
        const dateStr = new Date().toISOString().split('T')[0];
        const filename = `bigquery_release_notes_${activeFilter}_${dateStr}.csv`;
        link.setAttribute("download", filename);
        link.style.visibility = 'hidden';
        
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        
        showToast(`Exported ${filtered.length} updates to CSV.`, 'success');
    }

    /* --- Event Listeners --- */
    
    // Refresh & Export buttons
    refreshBtn.addEventListener('click', () => fetchNotes(true));
    exportCsvBtn.addEventListener('click', exportToCSV);
    errorRetryBtn.addEventListener('click', () => fetchNotes(true));
    
    // Search Box
    searchInput.addEventListener('input', (e) => {
        searchQuery = e.target.value.trim();
        
        if (searchQuery) {
            searchClearBtn.style.display = 'block';
        } else {
            searchClearBtn.style.display = 'none';
        }
        renderNotes();
    });
    
    searchClearBtn.addEventListener('click', () => {
        searchInput.value = '';
        searchQuery = '';
        searchClearBtn.style.display = 'none';
        searchInput.focus();
        renderNotes();
    });

    // Filter pills
    filterPills.addEventListener('click', (e) => {
        const pill = e.target.closest('.filter-pill');
        if (!pill) return;
        
        // Remove active class from all pills
        filterPills.querySelectorAll('.filter-pill').forEach(p => p.classList.remove('active'));
        
        // Add active to clicked
        pill.classList.add('active');
        
        activeFilter = pill.dataset.filter;
        renderNotes();
    });

    // Clear filters button (empty state helper)
    clearFiltersBtn.addEventListener('click', () => {
        searchInput.value = '';
        searchQuery = '';
        searchClearBtn.style.display = 'none';
        
        filterPills.querySelectorAll('.filter-pill').forEach(p => p.classList.remove('active'));
        filterPills.querySelector('[data-filter="all"]').classList.add('active');
        
        activeFilter = 'all';
        renderNotes();
    });

    // Modal behavior
    modalCloseBtn.addEventListener('click', closeTweetModal);
    
    tweetModal.addEventListener('click', (e) => {
        if (e.target === tweetModal) {
            closeTweetModal();
        }
    });

    tweetTextArea.addEventListener('input', updateCharCount);
    copyTweetBtn.addEventListener('click', copyTweetContent);
    sendTweetBtn.addEventListener('click', tweetNow);

    // Escape key closes modal
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && tweetModal.style.display === 'flex') {
            closeTweetModal();
        }
    });

    /* --- Application Bootstrapping --- */
    fetchNotes(false);
});
