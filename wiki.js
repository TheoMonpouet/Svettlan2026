const config = window.SUPABASE_CONFIG || {};
const searchForm = document.querySelector("#search-form");
const searchInput = document.querySelector("#search-input");
const statusElement = document.querySelector("#status");
const articleList = document.querySelector("#article-list");
const modal = document.querySelector("#article-modal");
const modalTitle = document.querySelector("#modal-title");
const modalContent = document.querySelector("#modal-content");
const modalDetails = document.querySelector("#modal-details");
const modalClose = document.querySelector("#modal-close");
const modalBack = document.querySelector("#modal-back");
const modalEdit = document.querySelector("#modal-edit");
const modalDelete = document.querySelector("#modal-delete");
const addButton = document.querySelector("#add-button");
const addModal = document.querySelector("#add-modal");
const addClose = document.querySelector("#add-close");
const addForm = document.querySelector("#add-form");
const addStatus = document.querySelector("#add-status");
const addTitle = document.querySelector("#add-title");
const addSubmit = document.querySelector("#add-submit");
const contentInput = addForm.elements.content;
const articleSuggestions = document.querySelector("#article-suggestions");
const imageFile = document.querySelector("#image-file");
const imagePreviews = document.querySelector("#image-previews");
const discardModal = document.querySelector("#discard-modal");
const discardCancel = document.querySelector("#discard-cancel");
const discardConfirm = document.querySelector("#discard-confirm");
const deleteConfirmModal = document.querySelector("#delete-confirm-modal");
const deleteCancel = document.querySelector("#delete-cancel");
const deleteConfirm = document.querySelector("#delete-confirm");
let articles = [];
let lastFocusedCard = null;
let lastFocusedAddButton = null;
let pendingImages = [];
let editMode = false;
let editingArticle = null;
let removedExistingImages = [];
let editBaseline = null;
let articlePath = [];
let mentionStart = -1;
let mentionQuery = "";
let mentionMatches = [];
let mentionActiveIndex = -1;

function isConfigured() {
    return Boolean(
        config.url &&
        config.anonKey &&
        !config.url.includes("your-project") &&
        !config.anonKey.includes("your-anon")
    );
}

function requestDeleteArticle() {
    deleteConfirmModal.hidden = false;
    deleteCancel.focus();
}

function cancelDeleteArticle() {
    deleteConfirmModal.hidden = true;
    modalDelete.focus();
}

async function deleteArticle() {
    if (!editingArticle) {
        return;
    }

    const articleToDelete = editingArticle;
    const imageUrls = (articleToDelete.article_images || []).map((image) => image.image_url);
    deleteConfirmModal.hidden = true;
    setStatus("Tar bort artikel...");

    try {
        const response = await fetch(
            `${config.url}/rest/v1/articles?id=eq.${encodeURIComponent(articleToDelete.id)}`,
            {
                method: "DELETE",
                headers: {
                    apikey: config.anonKey,
                    Authorization: `Bearer ${config.anonKey}`
                }
            }
        );
        if (!response.ok) {
            throw new Error(`Artikel kunde inte tas bort (${response.status})`);
        }

        articles = articles.filter((article) => article.id !== articleToDelete.id);
        renderArticles();
        closeModal();
        const cleanupFailed = await deleteUploadedImages(imageUrls);
        setStatus(
            cleanupFailed
                ? "Artikel borttagen, men en bild kunde inte tas bort."
                : "Artikel borttagen.",
            cleanupFailed
        );
    } catch (error) {
        setStatus(error.message, true);
    }
}

function setStatus(message, isError = false) {
    statusElement.textContent = message;
    statusElement.classList.toggle("error", isError);
}


function normalize(value) {
    return String(value || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
}

function decodeMentionValue(value) {
    try {
        return decodeURIComponent(value);
    } catch {
        return value;
    }
}

function formatDate(value) {
    if (!value) {
        return "";
    }

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
        return "";
    }

    return date.toLocaleDateString("sv-SE", {
        year: "numeric",
        month: "long",
        day: "numeric"
    });
}

function createArticleCard(article) {
    const card = document.createElement("article");
    card.className = "article-card";
    card.tabIndex = 0;
    card.setAttribute("role", "button");
    card.setAttribute("aria-label", `Öppna artikel: ${article.title || "(Ingen titel)"}`);

    const title = document.createElement("h2");
    title.textContent = article.title || "(Ingen titel)";

    card.append(title);
    card.addEventListener("click", () => openArticle(article, card));
    card.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            openArticle(article, card);
        }
    });

    return card;
}

function addDetail(label, value) {
    if (!value) {
        return;
    }

    const detail = document.createElement("div");
    detail.textContent = `${label}: ${value}`;
    modalDetails.append(detail);
}

function openArticle(article, card) {
    if (card) {
        lastFocusedCard = card;
        articlePath = [];
    }
    editingArticle = article;
    modalTitle.textContent = article.title || "(Ingen titel)";
    renderArticleContent(article.content || "", article.article_images || []);
    modalDetails.replaceChildren();

    addDetail("Skapad", formatDate(article.created_at));
    addDetail("Uppdaterad", formatDate(article.updated_at));

    modal.hidden = false;
    document.body.style.overflow = "hidden";
    updateModalBack();
    modalClose.focus();
}

function openReferencedArticle(article) {
    if (editingArticle) {
        articlePath.push(editingArticle);
    }
    openArticle(article);
}

function updateModalBack() {
    modalBack.hidden = articlePath.length === 0;
}

function goBackArticle() {
    const previousArticle = articlePath.pop();
    if (previousArticle) {
        openArticle(previousArticle);
    }
}

function renderArticleContent(content, images) {
    modalContent.replaceChildren();
    const imageMap = new Map(images.map((image) => [image.key, image.image_url]));
    const referencePattern = /\[\[article:([^|]+)\|([^\]]+)\]\]|\{([^{}]+)\}\{([^{}]+)\}/g;
    let lastIndex = 0;
    let match;

    while ((match = referencePattern.exec(content)) !== null) {
        modalContent.append(document.createTextNode(content.slice(lastIndex, match.index)));
        if (match[1]) {
            const articleId = decodeMentionValue(match[1]);
            const fallbackTitle = decodeMentionValue(match[2]);
            const referencedArticle = articles.find((article) => String(article.id) === articleId);
            const title = referencedArticle?.title || fallbackTitle;
            const reference = document.createElement("button");
            reference.className = "article-reference";
            reference.type = "button";
            reference.textContent = `@${title}`;
            reference.setAttribute("aria-label", `Öppna artikel ${title}`);
            if (referencedArticle) {
                reference.addEventListener("click", () => openReferencedArticle(referencedArticle));
            } else {
                reference.disabled = true;
                reference.title = "Den refererade artikeln finns inte längre.";
            }
            modalContent.append(reference);
            lastIndex = referencePattern.lastIndex;
            continue;
        }

        const key = match[3];
        const text = match[4];
        const imageUrl = imageMap.get(key);

        if (!imageUrl) {
            modalContent.append(document.createTextNode(match[0]));
            lastIndex = referencePattern.lastIndex;
            continue;
        }

        const reference = document.createElement("a");
        reference.className = "image-reference";
        reference.href = imageUrl;
        reference.target = "_blank";
        reference.rel = "noopener noreferrer";
        reference.setAttribute("aria-label", `Öppna bild för ${text} i ny flik`);

        const referenceText = document.createElement("span");
        referenceText.className = "image-reference-text";
        referenceText.textContent = text;

        const icon = document.createElement("span");
        icon.className = "image-reference-icon";
        icon.innerHTML = `
            <svg viewBox="0 0 24 24" aria-hidden="true">
                <rect x="3" y="4" width="18" height="16" rx="2"></rect>
                <circle cx="8.5" cy="9" r="1.5"></circle>
                <path d="M3 17l5-5 4 4 3-3 6 6"></path>
            </svg>
        `;
        icon.setAttribute("aria-hidden", "true");

        const tooltip = document.createElement("span");
        tooltip.className = "image-tooltip";
        const tooltipImage = document.createElement("img");
        tooltipImage.src = imageUrl;
        tooltipImage.alt = `Förhandsvisning för ${text}`;
        tooltip.append(tooltipImage);

        reference.append(referenceText, icon, tooltip);
        reference.addEventListener("mouseenter", () => positionTooltip(reference, tooltip));
        reference.addEventListener("focusin", () => positionTooltip(reference, tooltip));
        modalContent.append(reference);
        lastIndex = referencePattern.lastIndex;
    }

    modalContent.append(document.createTextNode(content.slice(lastIndex)));
}

function findMention() {
    const caret = contentInput.selectionStart;
    const beforeCaret = contentInput.value.slice(0, caret);
    const atIndex = beforeCaret.lastIndexOf("@");
    if (atIndex < 0) {
        return null;
    }
    const query = beforeCaret.slice(atIndex + 1);
    if (/[\r\n]/.test(query)) {
        return null;
    }
    return { start: atIndex, query };
}

function hideArticleSuggestions() {
    articleSuggestions.hidden = true;
    contentInput.setAttribute("aria-expanded", "false");
    contentInput.removeAttribute("aria-activedescendant");
    mentionStart = -1;
    mentionQuery = "";
    mentionMatches = [];
    mentionActiveIndex = -1;
}

function selectMention(article) {
    const caret = contentInput.selectionStart;
    const title = article.title || "(Ingen titel)";
    const token = `[[article:${encodeURIComponent(String(article.id))}|${encodeURIComponent(title)}]]`;
    contentInput.setRangeText(token, mentionStart, caret, "end");
    contentInput.focus();
    hideArticleSuggestions();
}

function renderMentionSuggestions() {
    articleSuggestions.replaceChildren();
    if (!mentionMatches.length) {
        hideArticleSuggestions();
        return;
    }

    const fragment = document.createDocumentFragment();
    mentionMatches.forEach((article, index) => {
        const option = document.createElement("button");
        option.className = "article-suggestion";
        option.type = "button";
        option.id = `article-suggestion-${index}`;
        option.role = "option";
        option.textContent = article.title || "(Ingen titel)";
        option.classList.toggle("active", index === mentionActiveIndex);
        option.addEventListener("mouseenter", () => {
            mentionActiveIndex = index;
            setActiveMentionSuggestion();
        });
        option.addEventListener("click", () => selectMention(article));
        fragment.append(option);
    });
    articleSuggestions.append(fragment);
    articleSuggestions.hidden = false;
    contentInput.setAttribute("aria-expanded", "true");
    const activeOption = articleSuggestions.querySelector(".article-suggestion.active");
    if (activeOption) {
        contentInput.setAttribute("aria-activedescendant", activeOption.id);
    } else {
        contentInput.removeAttribute("aria-activedescendant");
    }
}

function setActiveMentionSuggestion() {
    const options = [...articleSuggestions.querySelectorAll(".article-suggestion")];
    options.forEach((option, index) => {
        option.classList.toggle("active", index === mentionActiveIndex);
    });
    const activeOption = options[mentionActiveIndex];
    if (activeOption) {
        contentInput.setAttribute("aria-activedescendant", activeOption.id);
    } else {
        contentInput.removeAttribute("aria-activedescendant");
    }
}

function updateMentionSuggestions() {
    const mention = findMention();
    if (!mention) {
        hideArticleSuggestions();
        return;
    }

    mentionStart = mention.start;
    mentionQuery = mention.query;
    const normalizedQuery = normalize(mentionQuery);
    mentionMatches = articles
        .filter((article) => {
            if (editMode && article.id === editingArticle?.id) {
                return false;
            }
            return normalize(article.title).includes(normalizedQuery);
        })
        .sort((left, right) =>
            (left.title || "").localeCompare(right.title || "", "sv", {
                sensitivity: "base"
            })
        )
        .slice(0, 8);
    mentionActiveIndex = mentionMatches.length ? 0 : -1;
    renderMentionSuggestions();
}

function positionTooltip(reference, tooltip) {
    const referenceRect = reference.getBoundingClientRect();
    const tooltipRect = tooltip.getBoundingClientRect();
    const margin = 12;
    const maxLeft = window.innerWidth - tooltipRect.width - margin;
    const left = Math.min(
        Math.max(margin, referenceRect.left),
        Math.max(margin, maxLeft)
    );
    let top = referenceRect.bottom + 8;

    if (top + tooltipRect.height > window.innerHeight - margin) {
        top = referenceRect.top - tooltipRect.height - 8;
    }

    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${Math.max(margin, top)}px`;
    tooltip.style.bottom = "auto";
}

function closeModal(clearPath = true) {
    modal.hidden = true;
    document.body.style.overflow = "";
    if (clearPath) {
        articlePath = [];
    }
    updateModalBack();
    lastFocusedCard?.focus();
}

function renderArticles() {
    const query = normalize(searchInput.value.trim());
    const filteredArticles = query
        ? articles.filter((article) => {
            return normalize(article.title).includes(query);
        })
        : articles;
    filteredArticles.sort((left, right) =>
        (left.title || "").localeCompare(right.title || "", "sv", {
            sensitivity: "base"
        })
    );

    articleList.replaceChildren();

    if (!filteredArticles.length) {
        setStatus(query ? "Inga artiklar matchade sökningen." : "Inga artiklar finns.");
        return;
    }

    const fragment = document.createDocumentFragment();
    for (const article of filteredArticles) {
        fragment.append(createArticleCard(article));
    }
    articleList.append(fragment);

    setStatus("");
}

function setAddStatus(message, isError = false) {
    addStatus.textContent = message;
    addStatus.classList.toggle("error", isError);
}

function openAddModal() {
    editMode = false;
    editingArticle = null;
    editBaseline = null;
    addTitle.textContent = "Lägg till artikel";
    addSubmit.textContent = "Lägg till";
    addForm.reset();
    pendingImages = [];
    removedExistingImages = [];
    imagePreviews.replaceChildren();
    lastFocusedAddButton = document.activeElement;
    addModal.hidden = false;
    document.body.style.overflow = "hidden";
    addForm.elements.title.focus();
}

function openEditModal(article) {
    editMode = true;
    editingArticle = article;
    editBaseline = {
        title: article.title || "",
        content: article.content || "",
        keys: new Map((article.article_images || []).map((image) => [image.id, image.key]))
    };
    addTitle.textContent = "Redigera artikel";
    addSubmit.textContent = "Spara";
    addForm.reset();
    addForm.elements.title.value = article.title || "";
    addForm.elements.content.value = article.content || "";
    pendingImages = [];
    removedExistingImages = [];
    imagePreviews.replaceChildren();
    const existingImages = [...(article.article_images || [])].sort(
        (left, right) => (left.position || 0) - (right.position || 0)
    );
    for (const image of existingImages) {
        addExistingImage(image);
    }
    closeModal(false);
    lastFocusedAddButton = document.activeElement;
    addModal.hidden = false;
    document.body.style.overflow = "hidden";
    addForm.elements.title.focus();
}

function hasAddFormChanges() {
    const title = addForm.elements.title.value.trim();
    const content = addForm.elements.content.value.trim();
    const imageFiles = imageFile.files?.length || 0;
    const keyValues = [...addForm.querySelectorAll(".image-key")]
        .some((input) => input.value.trim());
    if (editMode) {
        const titleChanged = title !== editBaseline.title;
        const contentChanged = content !== editBaseline.content;
        const newFiles = pendingImages.some((entry) => entry.file);
        const keyChanged = pendingImages.some((entry) =>
            entry.existingId &&
            entry.keyInput.value.trim() !== (editBaseline.keys.get(entry.existingId) || "")
        );
        return Boolean(
            titleChanged ||
            contentChanged ||
            imageFiles ||
            newFiles ||
            keyChanged ||
            removedExistingImages.length
        );
    }
    return Boolean(title || content || imageFiles || keyValues || pendingImages.length);
}

function cancelDiscard() {
    discardModal.hidden = true;
    addClose.focus();
}

function confirmDiscard() {
    discardModal.hidden = true;
    addForm.reset();
    pendingImages = [];
    removedExistingImages = [];
    imagePreviews.replaceChildren();
    closeAddModal();
}

function requestCloseAddModal() {
    if (!hasAddFormChanges()) {
        closeAddModal();
        return;
    }
    discardModal.hidden = false;
    discardCancel.focus();
}

function closeAddModal() {
    addModal.hidden = true;
    document.body.style.overflow = "";
    setAddStatus("");
    for (const entry of pendingImages) {
        if (entry.previewUrl) {
            URL.revokeObjectURL(entry.previewUrl);
        }
    }

    pendingImages = [];
    removedExistingImages = [];
    imagePreviews.replaceChildren();
    addForm.reset();
    editMode = false;
    editingArticle = null;
    editBaseline = null;
    lastFocusedAddButton?.focus();
}

async function saveEdit(article) {
    const keys = pendingImages.map((entry) => entry.keyInput.value.trim());
    if (keys.some((key) => !key)) {
        setAddStatus("Alla bilder behöver en key.", true);
        return;
    }
    if (keys.some((key) => !/^[A-Za-z0-9_-]+$/.test(key))) {
        setAddStatus("Keys får bara innehålla bokstäver, siffror, bindestreck och understreck.", true);
        return;
    }
    if (new Set(keys).size !== keys.length) {
        setAddStatus("Alla keys måste vara unika.", true);
        return;
    }

    let uploadedImageUrls = [];
    let uploadedNewUrls = [];
    let currentImageRows = [];
    let oldRowsDeleted = false;
    const oldRows = (editingArticle.article_images || []).map((row) => ({
        ...row,
        article_id: editingArticle.id
    }));
    try {
        for (const entry of pendingImages) {
            if (entry.file) {
                const uploadedUrl = await uploadImage(entry.file);
                uploadedImageUrls.push(uploadedUrl);
                uploadedNewUrls.push(uploadedUrl);
            } else {
                uploadedImageUrls.push(entry.existingUrl);
            }
        }

        currentImageRows = uploadedImageUrls.map((image_url, position) => ({
            article_id: editingArticle.id,
            key: keys[position],
            image_url,
            position
        }));

        const updateResponse = await fetch(
            `${config.url}/rest/v1/articles?id=eq.${encodeURIComponent(editingArticle.id)}`,
            {
                method: "PATCH",
                headers: {
                    apikey: config.anonKey,
                    Authorization: `Bearer ${config.anonKey}`,
                    "Content-Type": "application/json",
                    Prefer: "return=representation"
                },
                body: JSON.stringify(article)
            }
        );
        if (!updateResponse.ok) {
            const error = await updateResponse.json().catch(() => null);
            throw new Error(error?.message || `Artikel kunde inte uppdateras (${updateResponse.status})`);
        }
        const updatedArticles = await updateResponse.json();
        const updatedArticle = updatedArticles[0] || editingArticle;

        const deleteResponse = await fetch(
            `${config.url}/rest/v1/article_images?article_id=eq.${encodeURIComponent(editingArticle.id)}`,
            {
                method: "DELETE",
                headers: {
                    apikey: config.anonKey,
                    Authorization: `Bearer ${config.anonKey}`
                }
            }
        );
        if (!deleteResponse.ok) {
            throw new Error(`Gamla bilder kunde inte tas bort (${deleteResponse.status})`);
        }
        oldRowsDeleted = true;

        let insertedImageRows = [];
        if (currentImageRows.length) {
            const insertResponse = await fetch(
                `${config.url}/rest/v1/article_images`,
                {
                    method: "POST",
                    headers: {
                        apikey: config.anonKey,
                        Authorization: `Bearer ${config.anonKey}`,
                        "Content-Type": "application/json",
                        Prefer: "return=representation"
                    },
                    body: JSON.stringify(currentImageRows)
                }
            );
            if (!insertResponse.ok) {
                const error = await insertResponse.json().catch(() => null);
                throw new Error(error?.message || `Nya bilder kunde inte sparas (${insertResponse.status})`);
            }
            insertedImageRows = await insertResponse.json();
        }

        const removedUrls = removedExistingImages.map((entry) => entry.existingUrl);
        const cleanupFailed = await deleteUploadedImages(removedUrls);
        Object.assign(editingArticle, updatedArticle, {
            article_images: currentImageRows.map((row, position) => ({
                id: insertedImageRows[position]?.id,
                key: row.key,
                image_url: row.image_url,
                position: row.position
            }))
        });
        renderArticles();
        closeAddModal();
        if (cleanupFailed) {
            setStatus("Artikel uppdaterad, men en borttagen bild kunde inte tas bort.", true);
        } else {
            setStatus("Artikel uppdaterad.");
        }
    } catch (error) {
        let restoreFailed = false;
        if (oldRowsDeleted && oldRows.length) {
            const restoreResponse = await fetch(
                `${config.url}/rest/v1/article_images`,
                {
                    method: "POST",
                    headers: {
                        apikey: config.anonKey,
                        Authorization: `Bearer ${config.anonKey}`,
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify(oldRows)
                }
            );
            restoreFailed = !restoreResponse.ok;
        }
        const cleanupFailed = await deleteUploadedImages(uploadedNewUrls);
        setAddStatus(
            cleanupFailed || restoreFailed
                ? `${error.message} Återställning eller uppladdad bild kunde inte tas bort.`
                : error.message,
            true
        );
    }
}

async function addArticle(event) {
    event.preventDefault();
    setAddStatus("Lägger till artikel...");

    const formData = new FormData(addForm);
    const article = {
        title: String(formData.get("title") || "").trim(),
        content: String(formData.get("content") || "").trim()
    };

    if (!article.title || !article.content) {
        setAddStatus("Titel och innehåll måste fyllas i.", true);
        if (!article.title) {
            addForm.elements.title.focus();
        } else {
            addForm.elements.content.focus();
        }
        return;
    }

    if (editMode) {
        await saveEdit(article);
        return;
    }

    let uploadedImageUrls = [];
    try {
        const keys = pendingImages.map((entry) => entry.keyInput.value.trim());
        if (keys.some((key) => !key)) {
            throw new Error("Alla bilder behöver en key.");
        }

        if (keys.some((key) => !/^[A-Za-z0-9_-]+$/.test(key))) {
            throw new Error("Keys får bara innehålla bokstäver, siffror, bindestreck och understreck.");
        }
        if (new Set(keys).size !== keys.length) {
            throw new Error("Alla keys måste vara unika.");
        }

        for (const entry of pendingImages) {
            uploadedImageUrls.push(await uploadImage(entry.file));
        }

        const response = await fetch(
            `${config.url}/rest/v1/articles`,
            {
                method: "POST",
                headers: {
                    apikey: config.anonKey,
                    Authorization: `Bearer ${config.anonKey}`,
                    "Content-Type": "application/json",
                    Prefer: "return=representation"
                },
                body: JSON.stringify(article)
            }
        );

        if (!response.ok) {
            const error = await response.json().catch(() => null);
            throw new Error(error?.message || `Begäran misslyckades (${response.status})`);
        }

        const insertedArticles = await response.json();
        const insertedArticle = insertedArticles[0];
        if (insertedArticle) {
            const imageRows = uploadedImageUrls.map((image_url, position) => ({
                article_id: insertedArticle.id,
                key: keys[position],
                image_url,
                position
            }));

            if (imageRows.length) {
                const imageResponse = await fetch(
                    `${config.url}/rest/v1/article_images`,
                    {
                        method: "POST",
                        headers: {
                            apikey: config.anonKey,
                            Authorization: `Bearer ${config.anonKey}`,
                            "Content-Type": "application/json"
                        },
                        body: JSON.stringify(imageRows)
                    }
                );

                if (!imageResponse.ok) {
                    const error = await imageResponse.json().catch(() => null);
                    throw new Error(error?.message || `Bildlänkar kunde inte sparas (${imageResponse.status})`);
                }
            }

            insertedArticle.article_images = uploadedImageUrls.map((image_url, position) => ({
                key: keys[position],
                image_url,
                position
            }));
            articles.unshift(insertedArticle);
        }

        addForm.reset();
        for (const entry of pendingImages) {
            if (entry.previewUrl) {
                URL.revokeObjectURL(entry.previewUrl);
            }
        }
        pendingImages = [];
        imagePreviews.replaceChildren();
        renderArticles();
        closeAddModal();
    } catch (error) {
        const cleanupFailed = await deleteUploadedImages(uploadedImageUrls);
        setAddStatus(
            cleanupFailed
                ? `${error.message} En uppladdad bild kunde inte tas bort.`
                : error.message,
            true
        );
    }

}

async function deleteUploadedImages(imageUrls) {
    let cleanupFailed = false;
    for (const imageUrl of imageUrls) {
        const publicPath = "/object/public/articles/";
        const pathIndex = imageUrl.indexOf(publicPath);
        if (pathIndex === -1) {
            cleanupFailed = true;
            continue;
        }
        const objectPath = decodeURIComponent(imageUrl.slice(pathIndex + publicPath.length));
        const deleteResponse = await fetch(
            `${config.url}/storage/v1/object/articles`,
            {
                method: "DELETE",
                headers: {
                    apikey: config.anonKey,
                    Authorization: `Bearer ${config.anonKey}`,
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({ prefixes: [objectPath] })
            }
        );
        if (!deleteResponse.ok) {
            cleanupFailed = true;
        }
    }
    return cleanupFailed;
}

function createImageName(file) {
    const extension = file.name.split(".").pop()?.toLowerCase() || "png";
    return `${Date.now()}-${crypto.randomUUID()}.${extension}`;
}

function getClipboardImageFiles(clipboardData) {
    const files = [...(clipboardData?.files || [])];
    for (const item of clipboardData?.items || []) {
        if (item.kind === "file" && item.type.startsWith("image/")) {
            const file = item.getAsFile();
            if (file) {
                files.push(file);
            }
        }
    }
    return files.filter((file, index) =>
        file.type.startsWith("image/") &&
        files.findIndex((item) =>
            item.name === file.name && item.size === file.size
        ) === index
    );
}

async function uploadImage(file) {
    if (!file || !file.type.startsWith("image/")) {
        throw new Error("Välj en giltig bildfil.");
    }

    setAddStatus("Laddar upp bild...");
    const fileName = createImageName(file);

    const response = await fetch(
        `${config.url}/storage/v1/object/articles/${encodeURIComponent(fileName)}`,
        {
            method: "POST",
            headers: {
                apikey: config.anonKey,
                Authorization: `Bearer ${config.anonKey}`,
                "Content-Type": file.type
            },
            body: file
        }
    );

    if (!response.ok) {
        const error = await response.json().catch(() => null);
        throw new Error(error?.message || `Bilduppladdning misslyckades (${response.status})`);
    }

    const imageUrl = `${config.url}/storage/v1/object/public/articles/${encodeURIComponent(fileName)}`;
    setAddStatus("Bild uppladdad.");
    return imageUrl;
}

function addPendingImage(file) {
    const entry = {
        keyInput: null,
        file,
        previewUrl: URL.createObjectURL(file)
    };
    const previewRow = document.createElement("div");
    previewRow.className = "image-entry";

    const preview = document.createElement("img");
    preview.className = "image-preview";
    preview.src = entry.previewUrl;
    preview.alt = "Förhandsvisning av vald bild";

    const keyInput = document.createElement("input");
    keyInput.className = "image-key";
    keyInput.type = "text";
    keyInput.required = true;
    keyInput.pattern = "[A-Za-z0-9_-]+";
    keyInput.placeholder = "Key, till exempel hero";
    keyInput.title = "Använd bokstäver, siffror, bindestreck eller understreck";
    entry.keyInput = keyInput;

    const removeButton = document.createElement("button");
    removeButton.className = "remove-image";
    removeButton.type = "button";
    removeButton.setAttribute("aria-label", "Ta bort bild");
    removeButton.innerHTML = `
        <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 5l14 14"></path>
            <path d="M19 5L5 19"></path>
        </svg>
    `;
    removeButton.addEventListener("click", () => {
        const pendingIndex = pendingImages.indexOf(entry);
        if (pendingIndex !== -1) {
            pendingImages.splice(pendingIndex, 1);
        }
        previewRow.remove();
        URL.revokeObjectURL(entry.previewUrl);
    });

    previewRow.append(preview, keyInput, removeButton);
    imagePreviews.append(previewRow);

    pendingImages.push(entry);
}

function addExistingImage(image) {
    const entry = {
        keyInput: null,
        file: null,
        existingUrl: image.image_url,
        existingId: image.id,
        previewUrl: null
    };
    const previewRow = document.createElement("div");
    previewRow.className = "image-entry";

    const preview = document.createElement("img");
    preview.className = "image-preview";
    preview.src = image.image_url;
    preview.alt = "Förhandsvisning av vald bild";

    const keyInput = document.createElement("input");
    keyInput.className = "image-key";
    keyInput.type = "text";
    keyInput.required = true;
    keyInput.pattern = "[A-Za-z0-9_-]+";
    keyInput.value = image.key || "";
    keyInput.placeholder = "Key, till exempel hero";
    keyInput.title = "Använd bokstäver, siffror, bindestreck eller understreck";
    entry.keyInput = keyInput;

    const removeButton = document.createElement("button");
    removeButton.className = "remove-image";
    removeButton.type = "button";
    removeButton.setAttribute("aria-label", "Ta bort bild");
    removeButton.innerHTML = `
        <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 5l14 14"></path>
            <path d="M19 5L5 19"></path>
        </svg>
    `;
    removeButton.addEventListener("click", () => {
        const pendingIndex = pendingImages.indexOf(entry);
        if (pendingIndex !== -1) {
            pendingImages.splice(pendingIndex, 1);
        }
        removedExistingImages.push(entry);
        previewRow.remove();
    });

    previewRow.append(preview, keyInput, removeButton);
    imagePreviews.append(previewRow);
    pendingImages.push(entry);
}

async function retrieveArticles() {
    if (!isConfigured()) {
        setStatus("Supabase är inte konfigurerat.", true);
        return;
    }

    setStatus("Laddar artiklar...");

    try {
        const response = await fetch(
            `${config.url}/rest/v1/articles?select=id,title,content,created_at,updated_at,article_images(id,key,image_url,position)&order=title.asc`,
            {
                headers: {
                    apikey: config.anonKey,
                    Authorization: `Bearer ${config.anonKey}`
                }
            }
        );

        if (!response.ok) {
            throw new Error(`Begäran misslyckades (${response.status})`);
        }

        articles = await response.json();
        renderArticles();
    } catch (error) {
        setStatus(error.message, true);
    }
}

searchForm.addEventListener("submit", (event) => {
    event.preventDefault();
    renderArticles();
});

searchInput.addEventListener("input", renderArticles);
imageFile.addEventListener("change", () => {
    for (const file of imageFile.files || []) {
        addPendingImage(file);
    }
});

addModal.addEventListener("paste", (event) => {
    const files = getClipboardImageFiles(event.clipboardData);
    if (!files.length) {
        return;
    }

    event.preventDefault();
    for (const file of files) {
        addPendingImage(file);
    }
});

modalClose.addEventListener("click", closeModal);
modalBack.addEventListener("click", goBackArticle);
modalEdit.addEventListener("click", () => openEditModal(editingArticle));
modalDelete.addEventListener("click", requestDeleteArticle);
addButton.addEventListener("click", openAddModal);
addClose.addEventListener("click", requestCloseAddModal);
addForm.addEventListener("submit", addArticle);
contentInput.addEventListener("input", updateMentionSuggestions);
contentInput.addEventListener("click", updateMentionSuggestions);
contentInput.addEventListener("keyup", (event) => {
    if (!["ArrowDown", "ArrowUp", "Enter", "Escape"].includes(event.key)) {
        updateMentionSuggestions();
    }
});
contentInput.addEventListener("keydown", (event) => {
    if (articleSuggestions.hidden) {
        return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        const direction = event.key === "ArrowDown" ? 1 : -1;
        mentionActiveIndex = (mentionActiveIndex + direction + mentionMatches.length) % mentionMatches.length;
        renderMentionSuggestions();
    } else if (event.key === "Enter" && mentionActiveIndex >= 0) {
        event.preventDefault();
        selectMention(mentionMatches[mentionActiveIndex]);
    } else if (event.key === "Escape") {
        event.preventDefault();
        hideArticleSuggestions();
    }
});
modal.addEventListener("click", (event) => {
    if (event.target === modal) {
        closeModal();
    }
});
addModal.addEventListener("click", (event) => {
    if (event.target === addModal) {
        requestCloseAddModal();
    }
});
deleteConfirmModal.addEventListener("click", (event) => {
    if (event.target === deleteConfirmModal) {
        cancelDeleteArticle();
    }
});

document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !deleteConfirmModal.hidden) {
        cancelDeleteArticle();
        return;
    }
    if (event.key === "Escape" && !modal.hidden) {
        closeModal();
    }
    if (event.key === "Escape" && !addModal.hidden) {
        if (!discardModal.hidden) {
            cancelDiscard();
        } else {
            requestCloseAddModal();
        }
    }
});

discardCancel.addEventListener("click", cancelDiscard);
discardConfirm.addEventListener("click", confirmDiscard);
deleteCancel.addEventListener("click", cancelDeleteArticle);
deleteConfirm.addEventListener("click", deleteArticle);

retrieveArticles();
