// --- FIREBASE CONFIGURATION ---
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { getFirestore, collection, getDocs, addDoc, updateDoc, deleteDoc, doc } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";

const firebaseConfig = {
    apiKey: "AIzaSyAU1Ahk2asBAEGZ-rjqfQ08iwA6i8XVUKa",
    authDomain: "bagsbymeer.firebaseapp.com",
    projectId: "bagsbymeer",
    storageBucket: "bagsbymeer.firebasestorage.app",
    messagingSenderId: "778662905536",
    appId: "1:778662905536:web:6a2840524c033c0d8a4f25",
    measurementId: "G-9Q7NREN303"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const auth = getAuth(app);

// IMPORTANT: Set this to the exact admin email you create in Firebase Authentication.
// The same email must appear in firestore.rules.
const ADMIN_EMAIL = "REPLACE_WITH_YOUR_ADMIN_EMAIL";

function escapeHtml(value = "") {
    return String(value).replace(/[&<>"']/g, (char) => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[char]);
}

function safeImageUrl(value) {
    const candidate = String(value || "logo.jpg").trim();
    if (candidate === "logo.jpg") return candidate;
    try {
        const parsed = new URL(candidate, window.location.href);
        return ["https:", "http:"].includes(parsed.protocol) ? parsed.href : "logo.jpg";
    } catch {
        return "logo.jpg";
    }
}

function showFirestoreError(context, error) {
    console.error(`${context}:`, error);
    if (error?.code === "permission-denied") {
        return "Firebase blocked this request. Check Firestore security rules.";
    }
    if (error?.code === "unavailable") {
        return "Firebase is temporarily unavailable. Check your internet connection.";
    }
    if (error?.code === "unauthenticated") {
        return "Please sign in to the admin account and try again.";
    }
    return `Could not load data (${escapeHtml(error?.code || "unknown error")}). Check the browser console for details.`;
}

let products = [];
let snapshots = [];
let filteredSnapshots = [];
let currentSnapshotIndex = 0;
let heroSnapshotsList = []; // Independent Hero Snapshot documents
let heroSnapshots = [];     // Image URLs array for hero rotation
let heroSnapIdx = 0;
let cart = [];
let activeFilter = 'all';
let activeSnapshotFilter = 'all';

// DOM Elements
const productGrid = document.getElementById('product-grid');
const adminLoginModal = document.getElementById('admin-login-modal');
const adminModal = document.getElementById('admin-modal');
const adminToggleBtn = document.getElementById('admin-toggle-btn');
const closeLogin = document.getElementById('close-login');
const closeAdmin = document.getElementById('close-admin');
const loginForm = document.getElementById('login-form');
const productForm = document.getElementById('product-form');
const snapshotForm = document.getElementById('snapshot-form');
const heroSnapshotForm = document.getElementById('hero-snapshot-form');
const adminProductList = document.getElementById('admin-product-list');
const adminSnapshotList = document.getElementById('admin-snapshot-list');
const adminHeroSnapshotList = document.getElementById('admin-hero-snapshot-list');

// Load Data from Firestore Database on Startup
async function loadData() {
    await loadProducts();
    await loadSnapshots();
    await loadHeroSnapshots();
}

// Load Products from Firestore
async function loadProducts() {
    try {
        const querySnapshot = await getDocs(collection(db, "bags"));
        products = [];
        querySnapshot.forEach((docSnap) => {
            products.push({ id: docSnap.id, ...docSnap.data() });
        });
        renderProducts(activeFilter);
        renderAdminList();
    } catch (error) {
        console.error("Error loading products:", error);
        productGrid.innerHTML = `<div class="col-span-full text-center py-8 text-red-600">${showFirestoreError("Error loading inventory", error)}</div>`;
    }
}

// Load Snapshots from Firestore (for the Marquee Gallery only)
async function loadSnapshots() {
    try {
        const querySnapshot = await getDocs(collection(db, "snapshots"));
        snapshots = [];
        querySnapshot.forEach((docSnap) => {
            const data = docSnap.id ? { id: docSnap.id, ...docSnap.data() } : docSnap.data();
            snapshots.push(data);
        });
        filterAndRenderSnapshots(activeSnapshotFilter);
        renderAdminSnapshotList();
    } catch (error) {
        console.error("Error loading snapshots:", error);
        const track = document.getElementById('snapshot-carousel-track');
        if (track) {
            track.innerHTML = `<div class="text-center py-8 text-red-600 w-full">${showFirestoreError("Error loading snapshots", error)}</div>`;
        }
    }
}

// Load Hero Preview Snapshots from Firestore (Dedicated Collection)
async function loadHeroSnapshots() {
    try {
        const querySnapshot = await getDocs(collection(db, "hero_snapshots"));
        heroSnapshotsList = [];
        heroSnapshots = [];
        querySnapshot.forEach((docSnap) => {
            const data = docSnap.id ? { id: docSnap.id, ...docSnap.data() } : docSnap.data();
            heroSnapshotsList.push(data);
            if (data.image) {
                const urls = data.image.split(',').map(u => u.trim()).filter(u => u.length > 0);
                heroSnapshots.push(...urls.map(url => safeImageUrl(url)));
            }
        });

        // Fallback default image if no hero photos uploaded yet
        if (heroSnapshots.length === 0) {
            heroSnapshots = ['https://i.ibb.co/HL15342k/Whats-App-Image-2026-10-29-at-22-29-29.jpg'];
        }

        const heroImg = document.getElementById('hero-snapshot-ticker');
        if (heroImg && heroSnapshots.length > 0) {
            heroImg.src = heroSnapshots[0];
        }

        renderAdminHeroSnapshotList();
    } catch (error) {
        console.error("Error loading hero snapshots:", error);
    }
}

// Render Products Grid
function renderProducts(filter = 'all') {
    productGrid.innerHTML = '';
    const filtered = filter === 'all' ? products : products.filter(p => p.category === filter);

    if (filtered.length === 0) {
        productGrid.innerHTML = `<div class="col-span-full text-center py-12 text-brand-600 font-light">No bags found in this category. Use the Admin panel to add some!</div>`;
        return;
    }

    filtered.forEach(product => {
        const isOutOfStock = product.stock === 'out';
        let imageUrls = product.image ? product.image.split(',').map(url => safeImageUrl(url)).filter(url => url.length > 0) : ['logo.jpg'];
        if (imageUrls.length === 0) imageUrls = ['logo.jpg'];

        const displayCategory = product.category === 'tote' ? 'pouch' : product.category;

        let imageHtml = '';
        if (imageUrls.length > 1) {
            const galleryId = `gallery-${product.id}`;
            let indicatorsHtml = '';
            imageUrls.forEach((url, idx) => {
                indicatorsHtml += `<button onclick="window.switchImage('${galleryId}', ${idx})" class="gallery-dot-${galleryId} w-2.5 h-2.5 rounded-full transition-all ${idx === 0 ? 'bg-white scale-125 shadow-md' : 'bg-white/50 hover:bg-white/80'}"></button>`;
            });

            imageHtml = `
                <div class="product-slider-container relative overflow-hidden aspect-square sm:aspect-[4/3] md:aspect-square bg-brand-100 group/gallery" data-gallery-id="${galleryId}">
                    <img id="${galleryId}-img" src="${escapeHtml(imageUrls[0])}" alt="${escapeHtml(product.name)}" class="w-full h-full object-cover group-hover:scale-105 transition-all duration-500 ${isOutOfStock ? 'opacity-50 grayscale' : ''}" data-urls='${escapeHtml(JSON.stringify(imageUrls))}' data-current="0">
                    <span class="absolute top-4 left-4 bg-white/90 backdrop-blur-md text-brand-900 text-xs font-semibold px-3 py-1 rounded-full uppercase tracking-wider">${escapeHtml(displayCategory)}</span>
                    ${isOutOfStock ? '<span class="absolute top-4 right-4 bg-red-600 text-white text-xs font-bold px-3 py-1 rounded-full uppercase">Out of Stock</span>' : ''}
                    <div class="absolute bottom-3 inset-x-0 flex items-center justify-between px-4 opacity-90 transition-opacity">
                        <button onclick="window.prevImage('${galleryId}')" class="bg-black/40 hover:bg-black/70 text-white w-7 h-7 rounded-full flex items-center justify-center backdrop-blur-sm text-xs transition"><i class="fa-solid fa-chevron-left"></i></button>
                        <div class="flex space-x-1.5 bg-black/30 backdrop-blur-sm px-2.5 py-1 rounded-full">${indicatorsHtml}</div>
                        <button onclick="window.nextImage('${galleryId}')" class="bg-black/40 hover:bg-black/70 text-white w-7 h-7 rounded-full flex items-center justify-center backdrop-blur-sm text-xs transition"><i class="fa-solid fa-chevron-right"></i></button>
                    </div>
                </div>
            `;
        } else {
            imageHtml = `
                <div class="relative overflow-hidden aspect-square sm:aspect-[4/3] md:aspect-square bg-brand-100">
                    <img src="${escapeHtml(imageUrls[0])}" alt="${escapeHtml(product.name)}" class="w-full h-full object-cover group-hover:scale-105 transition duration-500 ${isOutOfStock ? 'opacity-50 grayscale' : ''}">
                    <span class="absolute top-4 left-4 bg-white/90 backdrop-blur-md text-brand-900 text-xs font-semibold px-3 py-1 rounded-full uppercase tracking-wider">${escapeHtml(displayCategory)}</span>
                    ${isOutOfStock ? '<span class="absolute top-4 right-4 bg-red-600 text-white text-xs font-bold px-3 py-1 rounded-full uppercase">Out of Stock</span>' : ''}
                </div>
            `;
        }

        const card = document.createElement('div');
        card.className = 'group bg-white rounded-3xl overflow-hidden border border-brand-200/60 shadow-sm hover:shadow-xl transition duration-300 flex flex-col justify-between relative';
        card.innerHTML = `
            ${imageHtml}
            <div class="p-6 flex flex-col flex-grow justify-between">
                <div>
                    <h3 class="font-serif text-xl font-bold text-brand-900">${escapeHtml(product.name)}</h3>
                    <p class="text-brand-700 text-sm font-light mt-1 line-clamp-2">${escapeHtml(product.description)}</p>
                </div>
                <div class="flex items-center justify-between mt-6 pt-4 border-t border-brand-100">
                    <span class="text-lg font-bold text-brand-900">Rs. ${Number(product.price).toFixed(2)}</span>
                    ${isOutOfStock
                ? '<span class="text-xs font-semibold text-red-500 uppercase tracking-wider">Unavailable</span>'
                : `<button onclick="window.addToCart('${product.id}')" class="bg-brand-800 text-white px-4 py-2.5 rounded-xl text-sm font-medium hover:bg-brand-700 transition shadow-sm">+ Add</button>`
            }
                </div>
            </div>
        `;
        productGrid.appendChild(card);
    });
}

// Continuous Smooth Infinite Marquee Carousel with Center Hold & Dynamic Sizing
let marqueeOffset = 0;
let isMarqueeHovered = false;
let marqueeAnimationId = null;
let marqueeCards = [];
let marqueeCardWidth = 280;
let marqueeCardGap = 28;
let marqueeCardStride = 308;

// Hold Center photo state (2.5 seconds hold)
let isCenterHolding = false;
let centerHoldTimer = null;
let lastHeldCardIndex = -1;

function filterAndRenderSnapshots(filter) {
    activeSnapshotFilter = filter;
    filteredSnapshots = filter === 'all' ? snapshots : snapshots.filter(s => s.category === filter);
    currentSnapshotIndex = 0;
    if (centerHoldTimer) clearTimeout(centerHoldTimer);
    isCenterHolding = false;
    lastHeldCardIndex = -1;
    setupMarqueeCarousel();
}

function setupMarqueeCarousel() {
    const track = document.getElementById('snapshot-carousel-track');
    if (!track) return;

    if (marqueeAnimationId) {
        cancelAnimationFrame(marqueeAnimationId);
        marqueeAnimationId = null;
    }
    if (centerHoldTimer) {
        clearTimeout(centerHoldTimer);
        centerHoldTimer = null;
    }
    isCenterHolding = false;
    lastHeldCardIndex = -1;

    track.innerHTML = '';

    if (filteredSnapshots.length === 0) {
        track.innerHTML = `<div class="text-center py-12 text-brand-600 font-light w-full">No snapshots found in this category.</div>`;
        return;
    }

    // Responsive dimensions: compact sub-images
    const isMobile = window.innerWidth < 640;
    marqueeCardWidth = isMobile ? 200 : 270;
    marqueeCardGap = isMobile ? 18 : 28;
    marqueeCardStride = marqueeCardWidth + marqueeCardGap;

    // Build enough duplicates to ensure a truly seamless infinite loop
    const minCardsNeeded = Math.ceil((window.innerWidth + marqueeCardStride * 4) / marqueeCardStride) + 4;
    let sequence = [];
    while (sequence.length < Math.max(minCardsNeeded, filteredSnapshots.length * 4)) {
        sequence = sequence.concat(filteredSnapshots);
    }

    marqueeCards = [];
    marqueeOffset = 0;

    sequence.forEach((snapshot, idx) => {
        let imageUrls = snapshot.image ? snapshot.image.split(',').map(url => safeImageUrl(url)).filter(url => url.length > 0) : ['logo.jpg'];
        if (imageUrls.length === 0) imageUrls = ['logo.jpg'];

        const card = document.createElement('div');
        const halfCard = marqueeCardWidth / 2;
        card.className = 'absolute rounded-3xl overflow-hidden bg-white shadow-md border-4 border-white select-none pointer-events-none transition-shadow duration-300';
        card.style.left = '50%';
        card.style.top = '50%';
        card.style.marginLeft = `-${halfCard}px`;
        card.style.marginTop = `-${halfCard}px`;
        card.style.width = `${marqueeCardWidth}px`;
        card.style.height = `${marqueeCardWidth}px`;
        card.style.willChange = 'transform, opacity';

        card.innerHTML = `
            <img src="${escapeHtml(imageUrls[0])}" alt="BagsByMeer Snapshot" onerror="this.onerror=null; this.src='logo.jpg';" class="w-full h-full object-cover pointer-events-none">
        `;

        track.appendChild(card);
        marqueeCards.push({ element: card, initialX: idx * marqueeCardStride, index: idx });
    });

    animateMarquee();
}

function animateMarquee() {
    const stride = marqueeCardStride;
    const totalSpan = marqueeCards.length * stride;
    const halfWidth = window.innerWidth / 2;
    const maxRadius = halfWidth + stride;

    if (!isMarqueeHovered && !isCenterHolding) {
        // Continuous glide
        marqueeOffset += 1.2;

        // Check if a new card has entered the exact center (within small threshold)
        marqueeCards.forEach((item) => {
            let relX = (item.initialX - marqueeOffset);
            relX = ((relX + totalSpan / 2) % totalSpan + totalSpan) % totalSpan - totalSpan / 2;

            // When card reaches center and hasn't been held yet, hold for 2.5 seconds
            if (Math.abs(relX) < 1.4 && item.index !== lastHeldCardIndex) {
                lastHeldCardIndex = item.index;
                isCenterHolding = true;

                // Lock directly onto center for crisp display
                marqueeOffset = item.initialX;

                if (centerHoldTimer) clearTimeout(centerHoldTimer);
                centerHoldTimer = setTimeout(() => {
                    isCenterHolding = false;
                }, 2500); // 2.5 seconds pause
            }
        });
    }

    marqueeCards.forEach((item) => {
        let relX = (item.initialX - marqueeOffset);
        relX = ((relX + totalSpan / 2) % totalSpan + totalSpan) % totalSpan - totalSpan / 2;

        const absDist = Math.abs(relX);
        const focusZone = stride * 1.35;

        // Sub images are smaller (0.64 scale), center card enlarges prominently to 1.15x
        let scale = 0.64;
        let opacity = 0.45;
        let zIndex = 2;

        if (absDist < focusZone) {
            const progress = 1 - (absDist / focusZone);
            const smoothProgress = Math.sin((progress * Math.PI) / 2);
            scale = 0.64 + (1.15 - 0.64) * smoothProgress;
            opacity = 0.45 + (1.0 - 0.45) * smoothProgress;
            zIndex = Math.round(5 + 10 * smoothProgress); // Stays between 5 and 15 (well beneath header z-50)
        }

        item.element.style.transform = `translate3d(${relX}px, 0, 0) scale(${scale})`;
        item.element.style.opacity = opacity;
        item.element.style.zIndex = zIndex;

        if (absDist < stride * 0.4) {
            item.element.classList.add('shadow-2xl', 'border-brand-100');
            item.element.classList.remove('shadow-md', 'border-white');
        } else {
            item.element.classList.remove('shadow-2xl', 'border-brand-100');
            item.element.classList.add('shadow-md', 'border-white');
        }

        item.element.style.display = absDist > maxRadius ? 'none' : 'block';
    });

    marqueeAnimationId = requestAnimationFrame(animateMarquee);
}

// Smooth shift helper for navigation buttons with automatic 2.5s center hold
function targetShift(amount, targetIdx = -1) {
    if (centerHoldTimer) clearTimeout(centerHoldTimer);
    isCenterHolding = false;

    const startOffset = marqueeOffset;
    const endOffset = marqueeOffset - amount;
    const startTime = performance.now();
    const duration = 600;

    function stepShift(now) {
        const elapsed = now - startTime;
        const progress = Math.min(elapsed / duration, 1);
        const ease = 1 - Math.pow(1 - progress, 3);
        marqueeOffset = startOffset + (endOffset - startOffset) * ease;

        if (progress < 1) {
            requestAnimationFrame(stepShift);
        } else {
            // Once shift arrives at center, trigger 2.5s hold
            if (targetIdx !== -1) lastHeldCardIndex = targetIdx;
            isCenterHolding = true;
            centerHoldTimer = setTimeout(() => {
                isCenterHolding = false;
            }, 2500);
        }
    }

    requestAnimationFrame(stepShift);
}

// Navigation Controls
window.nextSnapshot = function () {
    const stride = marqueeCardStride;
    targetShift(-stride);
};

window.prevSnapshot = function () {
    const stride = marqueeCardStride;
    targetShift(stride);
};

// Window resize handler to recalculate dimensions
window.addEventListener('resize', () => {
    const isMobile = window.innerWidth < 640;
    const newWidth = isMobile ? 220 : 300;
    const newGap = isMobile ? 18 : 28;
    if (newWidth !== marqueeCardWidth || newGap !== marqueeCardGap) {
        setupMarqueeCarousel();
    }
});

// Automatic Product Slideshow Intervals
setInterval(() => {
    document.querySelectorAll('.product-slider-container').forEach(container => {
        const galleryId = container.getAttribute('data-gallery-id');
        if (galleryId) window.nextImage(galleryId);
    });
}, 4000);

// Hero Tilted Snapshot Ticker Rotation (Every 3 seconds)
setInterval(() => {
    const heroImg = document.getElementById('hero-snapshot-ticker');
    if (heroImg && heroSnapshots.length > 0) {
        heroImg.style.opacity = '0.3';
        setTimeout(() => {
            heroSnapIdx = (heroSnapIdx + 1) % heroSnapshots.length;
            heroImg.src = heroSnapshots[heroSnapIdx];
            heroImg.style.opacity = '1';
        }, 200);
    }
}, 3000);

window.nextHeroSnap = function () {
    const heroImg = document.getElementById('hero-snapshot-ticker');
    if (heroImg && heroSnapshots.length > 0) {
        heroSnapIdx = (heroSnapIdx + 1) % heroSnapshots.length;
        heroImg.src = heroSnapshots[heroSnapIdx];
    }
}

window.prevHeroSnap = function () {
    const heroImg = document.getElementById('hero-snapshot-ticker');
    if (heroImg && heroSnapshots.length > 0) {
        heroSnapIdx = (heroSnapIdx - 1 + heroSnapshots.length) % heroSnapshots.length;
        heroImg.src = heroSnapshots[heroSnapIdx];
    }
}

// Product Gallery Control Functions
window.switchImage = function (galleryId, index) {
    const imgElement = document.getElementById(`${galleryId}-img`);
    if (!imgElement) return;
    const urls = JSON.parse(imgElement.getAttribute('data-urls'));
    if (urls && urls[index]) {
        imgElement.setAttribute('data-current', index);
        imgElement.style.opacity = '0.3';
        setTimeout(() => {
            imgElement.src = urls[index];
            imgElement.style.opacity = '1';
        }, 150);

        const dots = document.querySelectorAll(`.gallery-dot-${galleryId}`);
        dots.forEach((dot, idx) => {
            dot.className = idx === index
                ? `gallery-dot-${galleryId} w-2.5 h-2.5 rounded-full transition-all bg-white scale-125 shadow-md`
                : `gallery-dot-${galleryId} w-2.5 h-2.5 rounded-full transition-all bg-white/50 hover:bg-white/80`;
        });
    }
}
window.nextImage = function (galleryId) {
    const imgElement = document.getElementById(`${galleryId}-img`);
    if (!imgElement) return;
    const urls = JSON.parse(imgElement.getAttribute('data-urls'));
    let current = parseInt(imgElement.getAttribute('data-current')) || 0;
    window.switchImage(galleryId, (current + 1) % urls.length);
}
window.prevImage = function (galleryId) {
    const imgElement = document.getElementById(`${galleryId}-img`);
    if (!imgElement) return;
    const urls = JSON.parse(imgElement.getAttribute('data-urls'));
    let current = parseInt(imgElement.getAttribute('data-current')) || 0;
    window.switchImage(galleryId, (current - 1 + urls.length) % urls.length);
}

// Admin Lists Renderers
function renderAdminList() {
    adminProductList.innerHTML = '';
    products.forEach(p => {
        const firstImg = p.image ? safeImageUrl(p.image.split(',')[0]) : 'logo.jpg';
        const item = document.createElement('div');
        item.className = 'flex items-center justify-between bg-white p-3 rounded-xl border border-brand-200 text-sm';
        item.innerHTML = `
            <div class="flex items-center space-x-3">
                <img src="${escapeHtml(safeImageUrl(firstImg))}" class="w-10 h-10 object-cover rounded-lg">
                <div>
                    <p class="font-bold text-brand-900">${escapeHtml(p.name)} <span class="text-xs font-normal text-brand-600">(Rs. ${escapeHtml(p.price)})</span></p>
                    <p class="text-xs ${p.stock === 'out' ? 'text-red-500' : 'text-green-600'}">${p.stock === 'out' ? 'Out of Stock' : 'In Stock'}</p>
                </div>
            </div>
            <div class="space-x-2">
                <button onclick="window.editProduct('${p.id}')" class="px-3 py-1 bg-brand-200 text-brand-900 rounded-lg text-xs font-medium">Edit</button>
                <button onclick="window.deleteProduct('${p.id}')" class="px-3 py-1 bg-red-100 text-red-700 rounded-lg text-xs font-medium">Delete</button>
            </div>
        `;
        adminProductList.appendChild(item);
    });
}

function renderAdminSnapshotList() {
    adminSnapshotList.innerHTML = '';
    snapshots.forEach(s => {
        const firstImg = s.image ? safeImageUrl(s.image.split(',')[0]) : 'logo.jpg';
        const item = document.createElement('div');
        item.className = 'flex items-center justify-between bg-white p-3 rounded-xl border border-brand-200 text-sm';
        item.innerHTML = `
            <div class="flex items-center space-x-3">
                <img src="${escapeHtml(safeImageUrl(firstImg))}" class="w-10 h-10 object-cover rounded-lg">
                <div>
                    <p class="font-bold text-brand-900">${escapeHtml(s.title)}</p>
                    <span class="text-xs font-semibold uppercase text-brand-600">${escapeHtml(s.category)}</span>
                </div>
            </div>
            <div class="space-x-2">
                <button onclick="window.editSnapshot('${s.id}')" class="px-3 py-1 bg-brand-200 text-brand-900 rounded-lg text-xs font-medium">Edit</button>
                <button onclick="window.deleteSnapshot('${s.id}')" class="px-3 py-1 bg-red-100 text-red-700 rounded-lg text-xs font-medium">Delete</button>
            </div>
        `;
        adminSnapshotList.appendChild(item);
    });
}

function renderAdminHeroSnapshotList() {
    adminHeroSnapshotList.innerHTML = '';
    if (heroSnapshotsList.length === 0) {
        adminHeroSnapshotList.innerHTML = `<p class="text-xs text-brand-600 italic">No custom hero preview photos yet. Using default bag photo.</p>`;
        return;
    }
    heroSnapshotsList.forEach(s => {
        const firstImg = s.image ? safeImageUrl(s.image.split(',')[0]) : 'logo.jpg';
        const item = document.createElement('div');
        item.className = 'flex items-center justify-between bg-white p-3 rounded-xl border border-brand-200 text-sm';
        item.innerHTML = `
            <div class="flex items-center space-x-3">
                <img src="${escapeHtml(safeImageUrl(firstImg))}" class="w-10 h-10 object-cover rounded-lg">
                <div>
                    <p class="font-bold text-brand-900">${escapeHtml(s.title)}</p>
                    <span class="text-xs text-brand-500 font-mono">${s.image.split(',').length} photo(s)</span>
                </div>
            </div>
            <div class="space-x-2">
                <button onclick="window.editHeroSnapshot('${s.id}')" class="px-3 py-1 bg-brand-200 text-brand-900 rounded-lg text-xs font-medium">Edit</button>
                <button onclick="window.deleteHeroSnapshot('${s.id}')" class="px-3 py-1 bg-red-100 text-red-700 rounded-lg text-xs font-medium">Delete</button>
            </div>
        `;
        adminHeroSnapshotList.appendChild(item);
    });
}

// Login & Form Submissions
loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('admin-email-input').value.trim().toLowerCase();
    const password = document.getElementById('admin-password-input').value;
    const submitButton = loginForm.querySelector('button[type="submit"]');

    if (ADMIN_EMAIL === "REPLACE_WITH_YOUR_ADMIN_EMAIL") {
        alert("Admin setup is incomplete. Set ADMIN_EMAIL in script.js and the matching email in firestore.rules first.");
        return;
    }
    if (email !== ADMIN_EMAIL.toLowerCase()) {
        alert("This email is not authorized for the BagsByMeer admin panel.");
        return;
    }

    submitButton.disabled = true;
    submitButton.textContent = "Signing in...";
    try {
        await signInWithEmailAndPassword(auth, email, password);
        adminLoginModal.classList.add('hidden');
        loginForm.reset();
        adminModal.classList.remove('hidden');
        await loadData();
    } catch (error) {
        console.error("Admin sign-in failed:", error);
        const messages = {
            "auth/invalid-credential": "Incorrect email or password.",
            "auth/user-not-found": "No admin account exists for this email.",
            "auth/wrong-password": "Incorrect email or password.",
            "auth/too-many-requests": "Too many attempts. Please try again later.",
            "auth/invalid-email": "Enter a valid email address."
        };
        alert(messages[error.code] || `Sign-in failed: ${error.code || error.message}`);
    } finally {
        submitButton.disabled = false;
        submitButton.textContent = "Sign in securely";
    }
});

const adminSignOutButton = document.getElementById('admin-sign-out');
if (adminSignOutButton) {
    adminSignOutButton.addEventListener('click', async () => {
        try {
            await signOut(auth);
            adminModal.classList.add('hidden');
            alert("You have been signed out of the admin panel.");
        } catch (error) {
            console.error("Admin sign-out failed:", error);
            alert("Could not sign out. Please try again.");
        }
    });
}

onAuthStateChanged(auth, (user) => {
    if (user && ADMIN_EMAIL !== "REPLACE_WITH_YOUR_ADMIN_EMAIL" && user.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase()) {
        // Keep the authenticated admin session; dashboard opens only when requested.
        return;
    }
    if (user && user.email?.toLowerCase() !== ADMIN_EMAIL.toLowerCase()) {
        signOut(auth).catch(error => console.error("Could not clear unauthorized session:", error));
    }
});

productForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const editId = document.getElementById('edit-product-id').value;
    const name = document.getElementById('p-name').value;
    const category = document.getElementById('p-category').value;
    const price = parseFloat(document.getElementById('p-price').value);
    const stock = document.getElementById('p-stock').value;
    const description = document.getElementById('p-desc').value;
    let image = document.getElementById('p-image').value.trim() || 'logo.jpg';

    const saveBtn = document.getElementById('save-product-btn');
    saveBtn.textContent = 'Saving...';
    saveBtn.disabled = true;

    try {
        const productData = { name, category, price, stock, description, image };
        if (editId) {
            await updateDoc(doc(db, "bags", editId), productData);
        } else {
            await addDoc(collection(db, "bags"), productData);
        }
        productForm.reset();
        document.getElementById('edit-product-id').value = '';
        document.getElementById('form-title').textContent = 'Add New Item';
        saveBtn.textContent = 'Save Item to Database';
        saveBtn.disabled = false;
        loadProducts();
    } catch (error) {
        console.error("Error saving product:", error);
        saveBtn.textContent = 'Save Item to Database';
        saveBtn.disabled = false;
    }
});

snapshotForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const editId = document.getElementById('edit-snapshot-id').value;
    const title = document.getElementById('s-title').value;
    const category = document.getElementById('s-category').value;
    const image = document.getElementById('s-image').value.trim();

    const saveBtn = document.getElementById('save-snapshot-btn');
    saveBtn.textContent = 'Saving...';
    saveBtn.disabled = true;

    try {
        const snapshotData = { title, category, image };
        if (editId) {
            await updateDoc(doc(db, "snapshots", editId), snapshotData);
        } else {
            await addDoc(collection(db, "snapshots"), snapshotData);
        }
        snapshotForm.reset();
        document.getElementById('edit-snapshot-id').value = '';
        document.getElementById('snapshot-form-title').textContent = 'Add New Snapshot Photo(s)';
        saveBtn.textContent = 'Save Snapshot';
        saveBtn.disabled = false;
        loadSnapshots();
    } catch (error) {
        console.error("Error saving snapshot:", error);
        saveBtn.textContent = 'Save Snapshot';
        saveBtn.disabled = false;
    }
});

window.editProduct = function (id) {
    const p = products.find(item => item.id === id);
    document.getElementById('edit-product-id').value = p.id;
    document.getElementById('p-name').value = p.name;
    document.getElementById('p-category').value = p.category;
    document.getElementById('p-price').value = p.price;
    document.getElementById('p-stock').value = p.stock || 'in';
    document.getElementById('p-image').value = p.image;
    document.getElementById('p-desc').value = p.description;
    document.getElementById('form-title').textContent = `Edit: ${escapeHtml(p.name)}`;
}

window.deleteProduct = function (id) {
    if (confirm("Are you sure you want to delete this bag?")) {
        deleteDoc(doc(db, "bags", id)).then(() => loadProducts());
    }
}

window.editSnapshot = function (id) {
    const s = snapshots.find(item => item.id === id);
    document.getElementById('edit-snapshot-id').value = s.id;
    document.getElementById('s-title').value = s.title;
    document.getElementById('s-category').value = s.category;
    document.getElementById('s-image').value = s.image;
    document.getElementById('snapshot-form-title').textContent = `Edit Snapshot: ${escapeHtml(s.title)}`;
}

window.deleteSnapshot = function (id) {
    if (confirm("Are you sure you want to delete this snapshot?")) {
        deleteDoc(doc(db, "snapshots", id)).then(() => loadSnapshots());
    }
}

// Hero Snapshot Form Submit (saves to hero_snapshots collection)
heroSnapshotForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const editId = document.getElementById('edit-hero-snapshot-id').value;
    const title = document.getElementById('hs-title').value;
    const image = document.getElementById('hs-image').value.trim();
    const saveBtn = document.getElementById('save-hero-snapshot-btn');
    saveBtn.textContent = 'Saving...';
    saveBtn.disabled = true;
    try {
        const data = { title, image };
        if (editId) {
            await updateDoc(doc(db, "hero_snapshots", editId), data);
        } else {
            await addDoc(collection(db, "hero_snapshots"), data);
        }
        heroSnapshotForm.reset();
        document.getElementById('edit-hero-snapshot-id').value = '';
        document.getElementById('hero-snapshot-form-title').textContent = 'Add Photo to Hero Top Section';
        saveBtn.textContent = 'Save Hero Photo';
        saveBtn.disabled = false;
        loadHeroSnapshots();
    } catch (err) {
        console.error("Error saving hero snapshot:", err);
        saveBtn.textContent = 'Save Hero Photo';
        saveBtn.disabled = false;
    }
});

window.editHeroSnapshot = function (id) {
    const s = heroSnapshotsList.find(item => item.id === id);
    if (!s) return;
    document.getElementById('edit-hero-snapshot-id').value = s.id;
    document.getElementById('hs-title').value = s.title;
    document.getElementById('hs-image').value = s.image;
    document.getElementById('hero-snapshot-form-title').textContent = `Edit Hero Photo: ${escapeHtml(s.title)}`;
};

window.deleteHeroSnapshot = function (id) {
    if (confirm("Delete this hero preview photo?")) {
        deleteDoc(doc(db, "hero_snapshots", id)).then(() => loadHeroSnapshots());
    }
};

// Filter button listeners
document.querySelectorAll('.filter-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
        document.querySelectorAll('.filter-btn').forEach(b => {
            b.classList.remove('bg-brand-800', 'text-brand-50');
            b.classList.add('bg-brand-200/60', 'text-brand-800');
        });
        e.target.classList.remove('bg-brand-200/60', 'text-brand-800');
        e.target.classList.add('bg-brand-800', 'text-brand-50');
        activeFilter = e.target.getAttribute('data-filter');
        renderProducts(activeFilter);
    });
});

document.querySelectorAll('.snapshot-filter-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
        document.querySelectorAll('.snapshot-filter-btn').forEach(b => {
            b.classList.remove('bg-brand-800', 'text-brand-50');
            b.classList.add('bg-brand-200/60', 'text-brand-800');
        });
        e.target.classList.remove('bg-brand-200/60', 'text-brand-800');
        e.target.classList.add('bg-brand-800', 'text-brand-50');
        const filter = e.target.getAttribute('data-filter');
        filterAndRenderSnapshots(filter);
    });
});

// Admin Tabs Switching
const tabProductsBtn = document.getElementById('tab-products-btn');
const tabSnapshotsBtn = document.getElementById('tab-snapshots-btn');
const tabHeroSnapshotsBtn = document.getElementById('tab-hero-snapshots-btn');
const adminProductsSection = document.getElementById('admin-products-section');
const adminSnapshotsSection = document.getElementById('admin-snapshots-section');
const adminHeroSnapshotsSection = document.getElementById('admin-hero-snapshots-section');

const ACTIVE_TAB_CLASS = "admin-tab px-4 py-2 rounded-xl text-sm font-bold bg-brand-800 text-white transition";
const INACTIVE_TAB_CLASS = "admin-tab px-4 py-2 rounded-xl text-sm font-medium bg-brand-100 text-brand-800 hover:bg-brand-200 transition";

function setAdminTab(activeBtn, activeSection) {
    [tabProductsBtn, tabSnapshotsBtn, tabHeroSnapshotsBtn].forEach(btn => {
        if (btn) btn.className = INACTIVE_TAB_CLASS;
    });
    [adminProductsSection, adminSnapshotsSection, adminHeroSnapshotsSection].forEach(sec => {
        if (sec) sec.classList.add('hidden');
    });
    if (activeBtn) activeBtn.className = ACTIVE_TAB_CLASS;
    if (activeSection) activeSection.classList.remove('hidden');
}

if (tabProductsBtn) tabProductsBtn.addEventListener('click', () => setAdminTab(tabProductsBtn, adminProductsSection));
if (tabSnapshotsBtn) tabSnapshotsBtn.addEventListener('click', () => setAdminTab(tabSnapshotsBtn, adminSnapshotsSection));
if (tabHeroSnapshotsBtn) tabHeroSnapshotsBtn.addEventListener('click', () => setAdminTab(tabHeroSnapshotsBtn, adminHeroSnapshotsSection));

// Cart Drawer Open/Close Helpers
function openCartDrawer() {
    document.getElementById('cart-drawer').classList.remove('hidden');
    const waBtn = document.getElementById('floating-whatsapp-btn');
    if (waBtn) waBtn.classList.add('hidden');
}

function closeCartDrawer() {
    document.getElementById('cart-drawer').classList.add('hidden');
    const waBtn = document.getElementById('floating-whatsapp-btn');
    if (waBtn) waBtn.classList.remove('hidden');
}

// Cart & Inquiry Handling
window.addToCart = function (productId) {
    const product = products.find(p => p.id === productId);
    const existing = cart.find(item => item.id === productId);
    if (existing) existing.quantity += 1;
    else cart.push({ ...product, quantity: 1 });
    updateCartUI();
    openCartDrawer();
}

window.changeCartQty = function (productId, delta) {
    const itemIndex = cart.findIndex(item => item.id === productId);
    if (itemIndex > -1) {
        cart[itemIndex].quantity += delta;
        if (cart[itemIndex].quantity <= 0) {
            cart.splice(itemIndex, 1);
        }
    }
    updateCartUI();
}

window.removeFromCart = function (productId) {
    cart = cart.filter(item => item.id !== productId);
    updateCartUI();
}

function updateCartUI() {
    const totalCount = cart.reduce((sum, item) => sum + item.quantity, 0);
    document.getElementById('cart-badge').textContent = totalCount;
    document.getElementById('cart-count-header').textContent = totalCount;

    const cartItemsContainer = document.getElementById('cart-items');
    if (cart.length === 0) {
        cartItemsContainer.innerHTML = `<p class="text-center text-brand-600 py-8 font-light">Your bag is currently empty.</p>`;
        document.getElementById('cart-subtotal').textContent = 'Rs. 0.00';
        return;
    }

    cartItemsContainer.innerHTML = '';
    let subtotal = 0;
    cart.forEach(item => {
        subtotal += item.price * item.quantity;
        const firstImg = item.image ? safeImageUrl(item.image.split(',')[0]) : 'logo.jpg';
        cartItemsContainer.innerHTML += `
            <div class="flex items-center justify-between bg-brand-100/50 p-3.5 rounded-2xl border border-brand-200/50 gap-3">
                <img src="${escapeHtml(safeImageUrl(firstImg))}" class="w-16 h-16 object-cover rounded-xl border border-brand-200/40">
                <div class="flex-grow min-w-0">
                    <h4 class="text-sm font-bold text-brand-900 truncate">${item.name}</h4>
                    <p class="text-xs text-brand-600 font-medium">Rs. ${Number(item.price).toFixed(2)}</p>
                    <div class="flex items-center space-x-2.5 mt-1.5">
                        <button onclick="window.changeCartQty('${item.id}', -1)" class="w-6 h-6 rounded-full bg-white hover:bg-brand-200 border border-brand-200 text-brand-800 text-xs flex items-center justify-center font-bold transition">−</button>
                        <span class="text-xs font-bold text-brand-900">${item.quantity}</span>
                        <button onclick="window.changeCartQty('${item.id}', 1)" class="w-6 h-6 rounded-full bg-white hover:bg-brand-200 border border-brand-200 text-brand-800 text-xs flex items-center justify-center font-bold transition">+</button>
                    </div>
                </div>
                <button onclick="window.removeFromCart('${item.id}')" aria-label="Remove item" class="text-red-400 hover:text-red-600 p-2 rounded-lg hover:bg-red-50 transition">
                    <i class="fa-solid fa-trash-can text-sm"></i>
                </button>
            </div>`;
    });
    document.getElementById('cart-subtotal').textContent = `Rs. ${subtotal.toFixed(2)}`;
}

window.setQuery = function (questionText) {
    document.getElementById('inquiry-message').value = questionText;
    document.getElementById('inquiry-message').focus();
}

// UI Toggles
adminToggleBtn.addEventListener('click', () => adminLoginModal.classList.remove('hidden'));
closeLogin.addEventListener('click', () => adminLoginModal.classList.add('hidden'));
closeAdmin.addEventListener('click', () => adminModal.classList.add('hidden'));

document.getElementById('reset-form').addEventListener('click', () => {
    productForm.reset();
    document.getElementById('edit-product-id').value = '';
    document.getElementById('form-title').textContent = 'Add New Item';
});

document.getElementById('reset-snapshot-form').addEventListener('click', () => {
    snapshotForm.reset();
    document.getElementById('edit-snapshot-id').value = '';
    document.getElementById('snapshot-form-title').textContent = 'Add New Snapshot Photo(s)';
});

document.getElementById('reset-hero-snapshot-form').addEventListener('click', () => {
    heroSnapshotForm.reset();
    document.getElementById('edit-hero-snapshot-id').value = '';
    document.getElementById('hero-snapshot-form-title').textContent = 'Add Photo to Hero Top Section';
});

document.getElementById('cart-btn').addEventListener('click', openCartDrawer);
document.getElementById('close-cart').addEventListener('click', closeCartDrawer);

// Close cart when clicking outside the panel (on the backdrop)
const cartDrawer = document.getElementById('cart-drawer');
if (cartDrawer) {
    cartDrawer.addEventListener('click', (e) => {
        if (e.target === cartDrawer) {
            closeCartDrawer();
        }
    });
}
document.getElementById('mobile-menu-btn').addEventListener('click', () => document.getElementById('mobile-menu').classList.remove('hidden'));
document.getElementById('close-mobile-menu').addEventListener('click', () => document.getElementById('mobile-menu').classList.add('hidden'));

// Initial Data Load
loadData();
