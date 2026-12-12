const config = window.SUPABASE_CONFIG || {};

const form = document.querySelector("#row-form");
const nameInput = document.querySelector("#name");
const textInput = document.querySelector("#text");
const statusElement = document.querySelector("#status");
const rowsElement = document.querySelector("#rows");
const bulkActions = document.querySelector(".bulk-actions");
const deleteAllButton = document.querySelector("#delete-all");
const markAllButton = document.querySelector("#mark-all");
const statOutstanding = document.querySelector("#stat-outstanding");
const statAssignment = document.querySelector("#stat-assignment");
const statUnpaidTotal = document.querySelector("#stat-unpaid-total");
const people = ["Théo", "Ralle", "Joel", "Dennis", "Andreas", "Edvin"];
let presentPeople = [...people];
let deleteConfirmTimeout;
let markConfirmTimeout;
let savedName = null;

try {
    savedName = localStorage.getItem("svettlan-selected-name");
} catch (error) {
    savedName = null;
}

if (savedName && [...nameInput.options].some((option) => option.value === savedName)) {
    nameInput.value = savedName;
}

async function retrievePresentPeople() {
    if (!isConfigured()) {
        return;
    }

    try {
        const response = await fetch(
            `${config.url}/rest/v1/PresentPeople?select=username,present&present=eq.true`,
            {
                headers: {
                    apikey: config.anonKey,
                    Authorization: `Bearer ${config.anonKey}`
                }
            }
        );

        if (!response.ok) {
            return;
        }

        const rows = await response.json();
        presentPeople = people.filter((person) =>
            rows.some((row) => row.username === person)
        );

        const selectedName = nameInput.value;
        nameInput.replaceChildren();
        for (const person of presentPeople) {
            const option = document.createElement("option");
            option.value = person;
            option.textContent = person;
            nameInput.append(option);
        }

        if (presentPeople.includes(selectedName)) {
            nameInput.value = selectedName;
        } else if (presentPeople.includes(savedName)) {
            nameInput.value = savedName;
        } else if (presentPeople.length) {
            nameInput.value = presentPeople[0];
        }

        if (nameInput.value) {
            try {
                localStorage.setItem("svettlan-selected-name", nameInput.value);
            } catch (error) {
                // The selection remains active for this page session.
            }
        }
    } catch (error) {
        presentPeople = [...people];
    }
}

nameInput.addEventListener("change", () => {
    try {
        localStorage.setItem("svettlan-selected-name", nameInput.value);
    } catch (error) {
        // The selection will remain active for this page session.
    }
});

function resetBulkButtonLabels() {
    deleteAllButton.dataset.confirming = "false";
    deleteAllButton.textContent = "Ta bort alla";
    markAllButton.dataset.confirming = "false";
    markAllButton.textContent = "Markera alla som klara";
}

function isConfigured() {
    return Boolean(
        config.url &&
        config.anonKey &&
        !config.url.includes("your-project") &&
        !config.anonKey.includes("your-anon")
    );
}

function setStatus(message, isError = false) {
    statusElement.textContent = message;
    statusElement.classList.toggle("error", isError);
}

function createHeaders(extraHeaders = {}) {
    return {
        apikey: config.anonKey,
        Authorization: `Bearer ${config.anonKey}`,
        "Content-Type": "application/json",
        ...extraHeaders
    };
}

async function request(path, options = {}) {
    const response = await fetch(`${config.url}/rest/v1/${encodeURIComponent(config.table)}${path}`, {
        ...options,
        headers: createHeaders(options.headers)
    });

    const text = await response.text();
    let data = null;

    if (text) {
        data = JSON.parse(text);
    }

    if (!response.ok) {
        const message = data?.message || data?.error_description || `Begäran misslyckades (${response.status})`;
        throw new Error(message);
    }

    return data;
}

function renderRows(rows) {
    rowsElement.replaceChildren();
    bulkActions.hidden = rows.length === 0;

    if (!rows.length) {
        setStatus("");
        return;
    }

    setStatus(`${rows.length} ${rows.length === 1 ? "rad" : "rader"} hittades.`);

    for (const row of rows) {
        const article = document.createElement("article");
        article.className = "data-row";

        const name = document.createElement("strong");
        name.textContent = row.Name || "(Inget namn)";

        const text = document.createElement("p");
        text.textContent = row.text || "";

        if (row.datetimeinsert) {
            article.dataset.tooltip = `Tillagd ${new Date(row.datetimeinsert).toLocaleString("sv-SE")}`;
        } else {
            article.dataset.tooltip = "Ingen tid för tillägg";
        }

        const deleteButton = document.createElement("button");
        deleteButton.type = "button";
        deleteButton.className = "delete-button";
        deleteButton.innerHTML = `<img src="./icons/delete.svg" alt="" aria-hidden="true">`;
        deleteButton.setAttribute("aria-label", "Ta bort rad");
        deleteButton.title = "Ta bort rad";
        deleteButton.addEventListener("click", () => deleteRow(row.id));

        const doneButton = document.createElement("button");
        doneButton.type = "button";
        doneButton.className = "done-button";
        doneButton.innerHTML = `
            <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M5 12l4 4L19 7"/>
            </svg>
        `;
        doneButton.setAttribute("aria-label", "Markera raden som klar");
        doneButton.title = "Markera raden som klar";
        doneButton.addEventListener("click", () => markRowDone(row.id));

        article.append(deleteButton, name, text, doneButton);
        rowsElement.append(article);
    }
}

async function retrieveRows() {
    if (!isConfigured()) {
        setStatus("Lägg till Supabase-URL och nyckel i supabase-config.js.", true);
        return;
    }

    setStatus("Laddar...");

    try {
        const rows = await request("?select=*&IsDone=eq.false&order=datetimeinsert.desc");
        renderRows(rows);
    } catch (error) {
        setStatus(error.message, true);
    }
}

async function insertRow(event) {
    event.preventDefault();

    const text = textInput.value.trim();
    if (!text) {
        setStatus("Textfältet får inte vara tomt.", true);
        textInput.focus();
        return;
    }

    if (!isConfigured()) {
        setStatus("Lägg till Supabase-URL och nyckel i supabase-config.js.", true);
        return;
    }

    const submitButton = form.querySelector("button[type='submit']");
    submitButton.disabled = true;
    setStatus("Lägger till rad...");

    try {
        await request("", {
            method: "POST",
            headers: { Prefer: "return=minimal" },
            body: JSON.stringify({
                Name: nameInput.value.trim(),
                text,
                IsDone: false
            })
        });

        textInput.value = "";
        await retrieveRows();
    } catch (error) {
        setStatus(error.message, true);
    } finally {
        submitButton.disabled = false;
    }
}

async function deleteRow(id) {
    if (!isConfigured()) {
        setStatus("Lägg till Supabase-URL och nyckel i supabase-config.js.", true);
        return;
    }

    setStatus("Tar bort rad...");

    try {
        await request(`?id=eq.${encodeURIComponent(id)}`, {
            method: "DELETE",
            headers: { Prefer: "return=minimal" }
        });
        await retrieveRows();
    } catch (error) {
        setStatus(error.message, true);
    }
}

async function markRowDone(id) {
    setStatus("Markerar raden som klar...");

    try {
        await request(`?id=eq.${encodeURIComponent(id)}`, {
            method: "PATCH",
            headers: { Prefer: "return=minimal" },
            body: JSON.stringify({
                IsDone: true,
                datetimemarkedasdone: new Date().toISOString()
            })
        });
        await retrieveRows();
    } catch (error) {
        setStatus(error.message, true);
    }
}

async function deleteAllRows() {
    if (!isConfigured()) {
        setStatus("Lägg till Supabase-URL och nyckel i supabase-config.js.", true);
        return;
    }

    const button = document.querySelector("#delete-all");
    if (button.dataset.confirming !== "true") {
        clearTimeout(markConfirmTimeout);
        resetBulkButtonLabels();
        button.dataset.confirming = "true";
        button.textContent = "Bekräfta borttagning";
        clearTimeout(deleteConfirmTimeout);
        deleteConfirmTimeout = window.setTimeout(resetBulkButtonLabels, 4000);
        return;
    }

    resetBulkButtonLabels();
    setStatus("Tar bort alla rader...");

    try {
        await request("?IsDone=eq.false", {
            method: "DELETE",
            headers: { Prefer: "return=minimal" }
        });
        await retrieveRows();
    } catch (error) {
        setStatus(error.message, true);
    }
}

async function markAllRowsDone() {
    if (!isConfigured()) {
        setStatus("Lägg till Supabase-URL och nyckel i supabase-config.js.", true);
        return;
    }

    const button = document.querySelector("#mark-all");
    if (button.dataset.confirming !== "true") {
        clearTimeout(deleteConfirmTimeout);
        resetBulkButtonLabels();
        button.dataset.confirming = "true";
        button.textContent = "Bekräfta markering";
        clearTimeout(markConfirmTimeout);
        markConfirmTimeout = window.setTimeout(resetBulkButtonLabels, 4000);
        return;
    }

    resetBulkButtonLabels();
    setStatus("Markerar alla rader som klara...");

    try {
        await request("?IsDone=eq.false", {
            method: "PATCH",
            headers: { Prefer: "return=minimal" },
            body: JSON.stringify({
                IsDone: true,
                datetimemarkedasdone: new Date().toISOString()
            })
        });
        await retrieveRows();
    } catch (error) {
        setStatus(error.message, true);
    }
}

async function checkUnassignedReceiptRows() {
    if (!isConfigured()) {
        statOutstanding.textContent = "–";
        statAssignment.textContent = "–";
        statUnpaidTotal.textContent = "–";
        return;
    }

    try {
        const response = await fetch(
            `${config.url}/rest/v1/ReceiptRows?select=id,Username,PaidBy,amount,is_paid,is_shared`,
            {
                headers: {
                    apikey: config.anonKey,
                    Authorization: `Bearer ${config.anonKey}`
                }
            }
        );

        if (!response.ok) {
            statOutstanding.textContent = "–";
            statAssignment.textContent = "–";
            statUnpaidTotal.textContent = "–";
            return;
        }

        const rows = await response.json();
        const outstandingRows = rows.filter((row) => row.is_paid !== true);
        const incompleteRows = outstandingRows.filter((row) =>
            row.is_shared !== true &&
            (row.Username == null || row.PaidBy == null)
        );
        const unpaidTotal = outstandingRows.reduce((total, row) => {
            const amount = Number(row.amount);
            return total + (Number.isFinite(amount) ? amount : 0);
        }, 0);

        statOutstanding.textContent = String(outstandingRows.length);
        statAssignment.textContent = String(incompleteRows.length);
        statUnpaidTotal.textContent =
            `${unpaidTotal.toFixed(2).replace(".", ",")} kr`;
    } catch (error) {
        statOutstanding.textContent = "–";
        statAssignment.textContent = "–";
        statUnpaidTotal.textContent = "–";
    }
}

textInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
        event.preventDefault();
        form.requestSubmit();
    }
});

deleteAllButton.addEventListener("click", deleteAllRows);
markAllButton.addEventListener("click", markAllRowsDone);
form.addEventListener("submit", insertRow);
retrieveRows();
checkUnassignedReceiptRows();
retrievePresentPeople();

if (isConfigured() && window.supabase) {
    const realtimeClient = window.supabase.createClient(
        config.url,
        config.anonKey
    );

    realtimeClient
        .channel("rows-live")
        .on(
            "postgres_changes",
            {
                event: "*",
                schema: "public",
                table: config.table
            },
            () => retrieveRows()
        )
        .subscribe();

    realtimeClient
        .channel("receipt-assignments-live")
        .on(
            "postgres_changes",
            {
                event: "*",
                schema: "public",
                table: "ReceiptRows"
            },
            () => checkUnassignedReceiptRows()
        )
        .subscribe();
}
