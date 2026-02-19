// State management
const state = {
    coins: [],
    favorites: JSON.parse(localStorage.getItem('cryptoFavorites')) || [],
    searchQuery: '',
    sortBy: 'market_cap',
    sortOrder: 'desc',
    autoRefresh: true,
    showFavorites: false,
    intervalId: null
};

// API Configuration
const API_URL = 'https://api.coingecko.com/api/v3/coins/markets';
const API_PARAMS = {
    vs_currency: 'usd',
    order: 'market_cap_desc',
    per_page: 20,
    page: 1,
    sparkline: true,
    price_change_percentage: '24h'
};

// DOM Elements
const elements = {
    cryptoList: document.getElementById('cryptoList'),
    favoritesList: document.getElementById('favoritesList'),
    searchInput: document.getElementById('searchInput'),
    sortBy: document.getElementById('sortBy'),
    sortOrder: document.getElementById('sortOrder'),
    themeToggle: document.getElementById('themeToggle'),
    autoRefreshToggle: document.getElementById('autoRefreshToggle'),
    favoritesToggle: document.getElementById('favoritesToggle'),
    favoritesSection: document.getElementById('favoritesSection'),
    allCoinsSection: document.getElementById('allCoinsSection'),
    lastUpdated: document.getElementById('lastUpdated'),
    loadingSpinner: document.getElementById('loadingSpinner'),
    errorMessage: document.getElementById('errorMessage'),
    toast: document.getElementById('toast'),
    favCount: document.getElementById('favCount')
};

// Initialize app
function init() {
    setupEventListeners();
    loadTheme();
    updateFavCount();
    fetchCryptoData();
    startAutoRefresh();
}

// Event listeners
function setupEventListeners() {
    elements.searchInput.addEventListener('input', handleSearch);
    elements.sortBy.addEventListener('change', handleSortChange);
    elements.sortOrder.addEventListener('click', toggleSortOrder);
    elements.themeToggle.addEventListener('click', toggleTheme);
    elements.autoRefreshToggle.addEventListener('click', toggleAutoRefresh);
    elements.favoritesToggle.addEventListener('click', toggleFavoritesView);
    elements.cryptoList.addEventListener('click', handleCardClick);
    elements.favoritesList.addEventListener('click', handleCardClick);
}

// Fetch crypto data
async function fetchCryptoData() {
    try {
        showLoading(true);
        hideError();

        const params = new URLSearchParams(API_PARAMS);
        const response = await fetch(`${API_URL}?${params}`);

        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);

        const data = await response.json();
        
        if (!data || data.length === 0) throw new Error('No data received');

        state.coins = data;
        renderCoins();
        updateLastUpdated();
        showLoading(false);
    } catch (error) {
        console.error('Fetch error:', error);
        showError(`Failed to fetch data: ${error.message}`);
        showLoading(false);
    }
}

// Render coins
function renderCoins() {
    const filteredCoins = filterAndSortCoins(state.coins);
    const favoriteCoins = state.coins.filter(coin => state.favorites.includes(coin.id));

    elements.cryptoList.innerHTML = filteredCoins.map(coin => createCoinCard(coin)).join('');
    
    if (state.showFavorites) {
        elements.favoritesList.innerHTML = favoriteCoins.length > 0
            ? favoriteCoins.map(coin => createCoinCard(coin)).join('')
            : '<p style="color: var(--text-secondary); text-align: center; padding: 2rem;">No favorites yet. Click the star icon to add coins!</p>';
    }
}

// Create coin card HTML
function createCoinCard(coin) {
    const isFavorite = state.favorites.includes(coin.id);
    const changeClass = coin.price_change_percentage_24h >= 0 ? 'positive' : 'negative';
    const changeSymbol = coin.price_change_percentage_24h >= 0 ? '▲' : '▼';

    return `
        <div class="crypto-card" data-coin-id="${coin.id}">
            <div class="card-header">
                <div class="coin-info">
                    <img src="${coin.image}" alt="${coin.name}" class="coin-logo">
                    <div class="coin-details">
                        <h3>${coin.name}</h3>
                        <span class="coin-symbol">${coin.symbol}</span>
                    </div>
                </div>
                <button class="favorite-btn" data-action="favorite" data-coin-id="${coin.id}">
                    ${isFavorite ? '⭐' : '☆'}
                </button>
            </div>
            <div class="coin-price">$${formatNumber(coin.current_price)}</div>
            <div class="coin-change ${changeClass}">
                ${changeSymbol} ${Math.abs(coin.price_change_percentage_24h).toFixed(2)}%
            </div>
            <div class="sparkline-container">
                <canvas class="sparkline" data-sparkline='${JSON.stringify(coin.sparkline_in_7d.price)}'></canvas>
            </div>
            <div class="coin-stats">
                <div class="stat-item">
                    <span class="stat-label">Market Cap</span>
                    <span class="stat-value">$${formatLargeNumber(coin.market_cap)}</span>
                </div>
                <div class="stat-item">
                    <span class="stat-label">24h Volume</span>
                    <span class="stat-value">$${formatLargeNumber(coin.total_volume)}</span>
                </div>
            </div>
        </div>
    `;
}

// Filter and sort coins
function filterAndSortCoins(coins) {
    let filtered = coins.filter(coin => {
        const query = state.searchQuery.toLowerCase();
        return coin.name.toLowerCase().includes(query) || coin.symbol.toLowerCase().includes(query);
    });

    filtered.sort((a, b) => {
        let aVal, bVal;

        switch (state.sortBy) {
            case 'price':
                aVal = a.current_price;
                bVal = b.current_price;
                break;
            case 'change':
                aVal = a.price_change_percentage_24h;
                bVal = b.price_change_percentage_24h;
                break;
            default:
                aVal = a.market_cap;
                bVal = b.market_cap;
        }

        return state.sortOrder === 'desc' ? bVal - aVal : aVal - bVal;
    });

    return filtered;
}

// Draw sparkline chart
function drawSparklines() {
    const canvases = document.querySelectorAll('.sparkline');
    
    canvases.forEach(canvas => {
        const data = JSON.parse(canvas.dataset.sparkline);
        const ctx = canvas.getContext('2d');
        const width = canvas.offsetWidth;
        const height = canvas.offsetHeight;
        
        canvas.width = width;
        canvas.height = height;

        if (!data || data.length === 0) return;

        const max = Math.max(...data);
        const min = Math.min(...data);
        const range = max - min;
        const step = width / (data.length - 1);

        const isPositive = data[data.length - 1] >= data[0];
        const gradient = ctx.createLinearGradient(0, 0, 0, height);
        
        if (isPositive) {
            gradient.addColorStop(0, 'rgba(16, 185, 129, 0.5)');
            gradient.addColorStop(1, 'rgba(16, 185, 129, 0.05)');
            ctx.strokeStyle = '#10b981';
        } else {
            gradient.addColorStop(0, 'rgba(239, 68, 68, 0.5)');
            gradient.addColorStop(1, 'rgba(239, 68, 68, 0.05)');
            ctx.strokeStyle = '#ef4444';
        }

        ctx.beginPath();
        data.forEach((value, index) => {
            const x = index * step;
            const y = height - ((value - min) / range) * height;
            
            if (index === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        });

        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.lineTo(width, height);
        ctx.lineTo(0, height);
        ctx.closePath();
        ctx.fillStyle = gradient;
        ctx.fill();
    });
}

// Handle card clicks (event delegation)
function handleCardClick(e) {
    if (e.target.dataset.action === 'favorite') {
        const coinId = e.target.dataset.coinId;
        toggleFavorite(coinId);
    }
}

// Toggle favorite
function toggleFavorite(coinId) {
    const index = state.favorites.indexOf(coinId);
    
    if (index > -1) {
        state.favorites.splice(index, 1);
        showToast('Removed from favorites');
    } else {
        state.favorites.push(coinId);
        showToast('Added to favorites');
    }

    localStorage.setItem('cryptoFavorites', JSON.stringify(state.favorites));
    updateFavCount();
    renderCoins();
    setTimeout(drawSparklines, 0);
}

// Search handler
function handleSearch(e) {
    state.searchQuery = e.target.value;
    renderCoins();
    setTimeout(drawSparklines, 0);
}

// Sort handlers
function handleSortChange(e) {
    state.sortBy = e.target.value;
    renderCoins();
    setTimeout(drawSparklines, 0);
}

function toggleSortOrder() {
    state.sortOrder = state.sortOrder === 'desc' ? 'asc' : 'desc';
    elements.sortOrder.textContent = state.sortOrder === 'desc' ? '↓' : '↑';
    elements.sortOrder.dataset.order = state.sortOrder;
    renderCoins();
    setTimeout(drawSparklines, 0);
}

// Theme toggle
function toggleTheme() {
    const currentTheme = document.body.dataset.theme;
    const newTheme = currentTheme === 'light' ? 'dark' : 'light';
    
    document.body.dataset.theme = newTheme;
    localStorage.setItem('theme', newTheme);
    elements.themeToggle.textContent = newTheme === 'light' ? '☀️' : '🌙';
    
    setTimeout(drawSparklines, 0);
}

function loadTheme() {
    const savedTheme = localStorage.getItem('theme') || 'dark';
    document.body.dataset.theme = savedTheme;
    elements.themeToggle.textContent = savedTheme === 'light' ? '☀️' : '🌙';
}

// Auto-refresh
function startAutoRefresh() {
    if (state.intervalId) clearInterval(state.intervalId);
    
    state.intervalId = setInterval(() => {
        if (state.autoRefresh) fetchCryptoData();
    }, 10000);
}

function toggleAutoRefresh() {
    state.autoRefresh = !state.autoRefresh;
    elements.autoRefreshToggle.textContent = state.autoRefresh ? '⏸️' : '▶️';
    elements.autoRefreshToggle.title = state.autoRefresh ? 'Pause auto-refresh' : 'Resume auto-refresh';
    showToast(state.autoRefresh ? 'Auto-refresh enabled' : 'Auto-refresh paused');
}

// Favorites view toggle
function toggleFavoritesView() {
    state.showFavorites = !state.showFavorites;
    
    if (state.showFavorites) {
        elements.favoritesSection.classList.remove('hidden');
        renderCoins();
        setTimeout(drawSparklines, 0);
    } else {
        elements.favoritesSection.classList.add('hidden');
    }
}

// Update favorites count
function updateFavCount() {
    elements.favCount.textContent = state.favorites.length;
}

// Update last updated timestamp
function updateLastUpdated() {
    const now = new Date();
    const timeString = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    elements.lastUpdated.textContent = `Updated: ${timeString}`;
}

// UI helpers
function showLoading(show) {
    elements.loadingSpinner.classList.toggle('hidden', !show);
}

function showError(message) {
    elements.errorMessage.textContent = message;
    elements.errorMessage.classList.remove('hidden');
}

function hideError() {
    elements.errorMessage.classList.add('hidden');
}

function showToast(message) {
    elements.toast.textContent = message;
    elements.toast.classList.remove('hidden');
    
    setTimeout(() => {
        elements.toast.classList.add('hidden');
    }, 3000);
}

// Number formatting
function formatNumber(num) {
    if (num >= 1) return num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    if (num >= 0.01) return num.toFixed(4);
    return num.toFixed(6);
}

function formatLargeNumber(num) {
    if (num >= 1e12) return (num / 1e12).toFixed(2) + 'T';
    if (num >= 1e9) return (num / 1e9).toFixed(2) + 'B';
    if (num >= 1e6) return (num / 1e6).toFixed(2) + 'M';
    if (num >= 1e3) return (num / 1e3).toFixed(2) + 'K';
    return num.toFixed(2);
}

// Observer for sparklines
const observer = new MutationObserver(() => {
    drawSparklines();
});

observer.observe(elements.cryptoList, { childList: true });
observer.observe(elements.favoritesList, { childList: true });

// Start the app
init();