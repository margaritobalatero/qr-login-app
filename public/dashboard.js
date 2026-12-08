
const API = "/api/images";

let images = [];
let currentSlide = 0;
let editingId = null;
let autoplay = true;
let autoplayTimer = null;
let isAdmin = false;

const carouselImage = document.getElementById("carouselImage");
const slideTitle = document.getElementById("slideTitle");
const slideCounter = document.getElementById("slideCounter");
const imageList = document.getElementById("imageList");
const message = document.getElementById("message");

const imageForm = document.getElementById("imageForm");
const titleInput = document.getElementById("title");
const imageUrlInput = document.getElementById("imageUrl");
const saveButton = document.getElementById("saveButton");
const cancelButton = document.getElementById("cancelButton");

const imageSearch = document.getElementById("imageSearch");

const adminLoginPanel = document.getElementById("adminLoginPanel");
const adminLoginForm = document.getElementById("adminLoginForm");
const adminUsername = document.getElementById("adminUsername");
const adminPassword = document.getElementById("adminPassword");
const adminMessage = document.getElementById("adminMessage");
const adminLoginButton = document.getElementById("adminLoginButton");
const adminLogoutButton = document.getElementById("adminLogoutButton");
const modeStatus = document.getElementById("modeStatus");

// Device QR elements
const generateDeviceQRButton =
    document.getElementById("generateDeviceQRButton");

const deviceQRSection =
    document.getElementById("deviceQRSection");

const deviceQR =
    document.getElementById("deviceQR");

const deviceQRStatus =
    document.getElementById("deviceQRStatus");

let deviceQRTimer = null;

// =====================================
// API HELPER
// =====================================


async function apiRequest(url, options = {}) {
    const {
        suppressLoginRedirect = false,
        ...fetchOptions
    } = options;

    const response = await fetch(url, {
        ...fetchOptions,
        credentials: "same-origin",
        headers: {
            "Content-Type": "application/json",
            ...fetchOptions.headers
        }
    });

    if (response.status === 401 && !suppressLoginRedirect) {
        window.location.replace("/");
        throw new Error("Your session has expired. Please log in again.");
    }

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || "Request failed");
    }

    return data;
}


// =====================================
// ADMIN STATUS
// =====================================

function updateAdminInterface() {
    document.body.classList.toggle("is-admin", isAdmin);

    modeStatus.textContent = isAdmin
        ? "Admin Mode"
        : "Visitor Mode";

    adminLoginButton.hidden = isAdmin;
    adminLogoutButton.hidden = !isAdmin;

    if (!isAdmin) {
        cancelEdit();
    }

    displayImageList();
}

async function checkAdminStatus() {
    try {
        const data = await apiRequest("/api/admin/status");

        isAdmin = data.isAdmin === true;

        updateAdminInterface();

    } catch (error) {
        console.error("Could not check admin status:", error);
    }
}

// =====================================
// ADMIN LOGIN
// =====================================

function showAdminLogin() {
    adminLoginPanel.style.display = "block";
    adminMessage.textContent = "";

    adminLoginPanel.scrollIntoView({
        behavior: "smooth",
        block: "center"
    });
}

function hideAdminLogin() {
    adminLoginPanel.style.display = "none";
    adminLoginForm.reset();
    adminMessage.textContent = "";
}

adminLoginForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const username = adminUsername.value.trim();
    const password = adminPassword.value;

    try {
        adminMessage.textContent = "Checking credentials...";

        const data = await apiRequest("/api/admin/login", {
    method: "POST",
    suppressLoginRedirect: true,
    body: JSON.stringify({
        username,
        password
    })
});

        isAdmin = data.isAdmin === true;

        updateAdminInterface();
        hideAdminLogin();

        adminMessage.textContent = "";

        message.textContent = "Administrator login successful!";

    } catch (error) {
        adminMessage.textContent = error.message;
    }
});

// =====================================
// ADMIN LOGOUT
// =====================================

async function adminLogout() {
    try {
        const data = await apiRequest("/api/admin/logout", {
            method: "POST"
        });

        isAdmin = false;

        updateAdminInterface();

        message.textContent = data.message ||
            "Returned to Visitor Mode.";

    } catch (error) {
        message.textContent = error.message;
    }
}

// =====================================
// GENERATE QR FOR ANOTHER DEVICE
// =====================================

async function generateDeviceQR() {
    try {
        generateDeviceQRButton.disabled = true;
        generateDeviceQRButton.textContent = "Generating...";

        clearTimeout(deviceQRTimer);

        deviceQRSection.hidden = true;
        deviceQR.removeAttribute("src");

        const data = await apiRequest("/api/device-qr");

        deviceQR.src = data.qrDataUrl;

        deviceQRSection.hidden = false;

        deviceQRStatus.textContent =
            "Waiting for another device to scan...";

        deviceQRTimer = setTimeout(() => {
            deviceQR.removeAttribute("src");

            deviceQRStatus.textContent =
                "QR code expired. Generate a new one if needed.";

        }, data.expiresIn * 1000);

    } catch (error) {
        alert(error.message);

    } finally {
        generateDeviceQRButton.disabled = false;
        generateDeviceQRButton.textContent = "Generate QR Code";
    }
}

// Close QR display
function closeDeviceQR() {
    clearTimeout(deviceQRTimer);

    deviceQR.removeAttribute("src");
    deviceQRSection.hidden = true;
    deviceQRStatus.textContent = "";
}

// =====================================
// READ: LOAD IMAGES
// =====================================

async function loadImages() {
    try {
        images = await apiRequest(API);

        if (currentSlide >= images.length) {
            currentSlide = Math.max(0, images.length - 1);
        }

        displaySlide();
        displayImageList();

    } catch (error) {
        message.textContent = error.message;
    }
}

// =====================================
// CAROUSEL
// =====================================

function displaySlide() {
    if (images.length === 0) {
        carouselImage.removeAttribute("src");
        slideTitle.textContent = "No images available";
        slideCounter.textContent = "0 / 0";
        return;
    }

    const image = images[currentSlide];

    carouselImage.src = image.imageUrl;
    carouselImage.alt = image.title;
    slideTitle.textContent = image.title;

    slideCounter.textContent =
        `${currentSlide + 1} / ${images.length}`;
}

function nextSlide() {
    if (images.length === 0) return;

    currentSlide = (currentSlide + 1) % images.length;
    displaySlide();
}

function previousSlide() {
    if (images.length === 0) return;

    currentSlide =
        (currentSlide - 1 + images.length) % images.length;

    displaySlide();
}

// =====================================
// AUTOPLAY
// =====================================

function startAutoplay() {
    clearInterval(autoplayTimer);

    autoplayTimer = setInterval(() => {
        if (autoplay && images.length > 1) {
            nextSlide();
        }
    }, 3000);
}

function toggleAutoplay() {
    autoplay = !autoplay;

    document.getElementById("playButton").textContent =
        autoplay ? "Pause" : "Play";

    if (autoplay) {
        startAutoplay();
    }
}

// =====================================
// CREATE / UPDATE IMAGE
// =====================================

imageForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (!isAdmin) {
        message.textContent = "Administrator access required.";
        return;
    }

    const title = titleInput.value.trim();
    const imageUrl = imageUrlInput.value.trim();

    try {
        saveButton.disabled = true;

        const editing = Boolean(editingId);

        const url = editing
            ? `${API}/${editingId}`
            : API;

        await apiRequest(url, {
            method: editing ? "PUT" : "POST",
            body: JSON.stringify({ title, imageUrl })
        });

        message.textContent = editing
            ? "Image updated successfully!"
            : "Image saved successfully!";

        cancelEdit();
        await loadImages();

    } catch (error) {
        message.textContent = error.message;

    } finally {
        saveButton.disabled = false;
    }
});

// =====================================
// DISPLAY IMAGE LIST
// =====================================

function displayImageList(list = images) {
    imageList.replaceChildren();

    if (list.length === 0) {
        imageList.textContent = "No images saved yet.";
        return;
    }

    list.forEach((image) => {
        const item = document.createElement("div");
        item.className = "image-item";

        const thumbnail = document.createElement("img");
        thumbnail.src = image.imageUrl;
        thumbnail.alt = image.title;

        const info = document.createElement("div");
        info.className = "image-info";

        const name = document.createElement("strong");
        name.textContent = image.title;

        info.appendChild(name);

        item.append(thumbnail, info);

                const editButton = document.createElement("button");
        editButton.textContent = "Edit";
        editButton.className = "edit";

        editButton.addEventListener("click", () => {
            editImage(image._id);
        });

        const deleteButton = document.createElement("button");
        deleteButton.textContent = "Delete";
        deleteButton.className = "delete";

        deleteButton.addEventListener("click", () => {
            deleteImage(image._id);
        });

        item.append(editButton, deleteButton);

        imageList.appendChild(item);
    });
}

// =====================================
// EDIT IMAGE
// =====================================

function editImage(id) {
    if (!isAdmin) {
        message.textContent = "Administrator access required.";
        return;
    }
    const image = images.find(item => item._id === id);

    if (!image) return;

    editingId = id;

    titleInput.value = image.title;
    imageUrlInput.value = image.imageUrl;

    document.getElementById("formTitle").textContent =
        "Edit Image";

    saveButton.textContent = "Update Image";
    cancelButton.hidden = false;

    window.scrollTo({
        top: 0,
        behavior: "smooth"
    });
}

// =====================================
// CANCEL EDIT
// =====================================

function cancelEdit() {
    editingId = null;

    imageForm.reset();

    document.getElementById("formTitle").textContent =
        "Add New Image";

    saveButton.textContent = "Save Image";
    cancelButton.hidden = true;
}

// =====================================
// DELETE IMAGE
// =====================================

async function deleteImage(id) {
    if (!isAdmin) {
        message.textContent = "Administrator access required.";
        return;
    }

    const confirmed = confirm(
        "Are you sure you want to delete this image?"
    );

    if (!confirmed) return;

    try {
        await apiRequest(`${API}/${id}`, {
            method: "DELETE"
        });

        message.textContent = "Image deleted successfully!";

        await loadImages();

    } catch (error) {
        message.textContent = error.message;
    }
}

// =====================================
// SEARCH IMAGES
// =====================================

function searchImages() {
    const query = imageSearch.value.trim().toLowerCase();

    const filteredImages = images.filter(image =>
        image.title.toLowerCase().includes(query)
    );

    currentSlide = 0;

    displayImageList(filteredImages);

    if (filteredImages.length === 0) {
        carouselImage.removeAttribute("src");
        slideTitle.textContent = "No matching images found";
        slideCounter.textContent = "0 / 0";
        return;
    }

    displayFilteredSlide(filteredImages);
}

function displayFilteredSlide(filteredImages) {
    const image = filteredImages[currentSlide];

    carouselImage.src = image.imageUrl;
    carouselImage.alt = image.title;
    slideTitle.textContent = image.title;

    slideCounter.textContent =
        `${currentSlide + 1} / ${filteredImages.length}`;
}

function clearImageSearch() {
    imageSearch.value = "";
    currentSlide = 0;

    displayImageList();
    displaySlide();
}

// =====================================
// FULL LOGOUT
// =====================================

function logout() {
    window.location.replace("/logout");
}

// =====================================
// INITIALIZE DASHBOARD
// =====================================

async function initializeDashboard() {
    await checkAdminStatus();
    await loadImages();
    startAutoplay();
}

initializeDashboard();
