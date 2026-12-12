const promptField = document.querySelector("#chatgpt-prompt");
const copyPromptButton = document.querySelector("#copy-prompt");
const copyStatus = document.querySelector("#copy-status");
const csvInput = document.querySelector("#csv-input");
const parseCsvButton = document.querySelector("#parse-csv");
const parseStatus = document.querySelector("#parse-status");
const receiptRows = document.querySelector("#receipt-rows");
const addRowButton = document.querySelector("#add-row");
const receiptTotal = document.querySelector("#receipt-total");
const saveButton = document.querySelector("#save-receipt");
const saveStatus = document.querySelector("#save-status");
const receiptPayer = document.querySelector("#receipt-payer");
const config = window.SUPABASE_CONFIG || {};
const people = ["Théo", "Ralle", "Joel", "Dennis", "Andreas", "Edvin"];
let presentPeople = [...people];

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

        if (response.ok) {
            const rows = await response.json();
            presentPeople = people.filter((person) =>
                rows.some((row) => row.username === person)
            );
            updatePayerOptions();
        }
    } catch (error) {
        presentPeople = [...people];
    }
}

function updatePayerOptions() {
    for (const option of [...receiptPayer.options]) {
        if (option.value) {
            const isPresent = presentPeople.includes(option.value);
            option.hidden = !isPresent;
            option.disabled = !isPresent;
        }
    }

    if (receiptPayer.value && !presentPeople.includes(receiptPayer.value)) {
        receiptPayer.value = "";
    }
}

function setStatus(element, message, isError = false) {
    element.textContent = message;
    element.classList.toggle("error", isError);
}

async function copyPrompt() {
    try {
        await navigator.clipboard.writeText(promptField.value);
        setStatus(copyStatus, "Prompten kopierades.");
    } catch (error) {
        promptField.select();
        const copied = document.execCommand("copy");
        setStatus(
            copyStatus,
            copied ? "Prompten kopierades." : "Markera prompten och kopiera den manuellt.",
            !copied
        );
    }
}

function parseCsvLine(line) {
    const values = [];
    let value = "";
    let quoted = false;

    for (let index = 0; index < line.length; index += 1) {
        const character = line[index];

        if (character === '"') {
            if (quoted && line[index + 1] === '"') {
                value += '"';
                index += 1;
            } else {
                quoted = !quoted;
            }
        } else if (character === "," && !quoted) {
            values.push(value.trim());
            value = "";
        } else {
            value += character;
        }
    }

    values.push(value.trim());
    return values;
}

function parseCsv(csv) {
    const lines = csv
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);

    if (!lines.length) {
        return [];
    }

    const headerValues = parseCsvLine(lines[0]).map((value) =>
        value.toLowerCase().trim()
    );
    const itemIndex = headerValues.findIndex((value) =>
        ["item", "artikel", "name", "namn"].includes(value)
    );
    const costIndex = headerValues.findIndex((value) =>
        ["cost", "price", "pris", "amount"].includes(value)
    );
    const hasHeader = itemIndex >= 0 || costIndex >= 0;
    const startIndex = hasHeader ? 1 : 0;
    const resolvedItemIndex = itemIndex >= 0 ? itemIndex : 0;
    const resolvedCostIndex = costIndex >= 0 ? costIndex : 1;
    const rows = [];

    for (let lineIndex = startIndex; lineIndex < lines.length; lineIndex += 1) {
        const values = parseCsvLine(lines[lineIndex]);
        const item = values[resolvedItemIndex]?.trim() || "";
        const costValue = (values[resolvedCostIndex] || "")
            .replace(/\s*(kr|sek)\s*/gi, "")
            .replace(",", ".");
        const cost = Number(costValue);

        if (item && Number.isFinite(cost)) {
            rows.push({ item, cost });
        }
    }

    return rows;
}

function updateReceiptTotal() {
    let total = 0;
    let hasValidRow = false;

    for (const row of receiptRows.querySelectorAll(".receipt-row")) {
        const inputs = row.querySelectorAll("input");
        const name = inputs[0].value.trim();
        const costInput = inputs[1];
        const cost = Number(costInput.value);
        if (Number.isFinite(cost)) {
            total += cost;
        }
        if (name && Number.isFinite(cost)) {
            hasValidRow = true;
        }
    }

    receiptTotal.textContent =
        `Totalt: ${total.toFixed(2).replace(".", ",")} kr`;
    saveButton.disabled = !hasValidRow || !receiptPayer.value;
}

function addReceiptRow(row = { item: "", cost: "" }) {
    const rowElement = document.createElement("div");
    rowElement.className = "receipt-row";

    const itemInput = document.createElement("input");
    itemInput.type = "text";
    itemInput.value = row.item;
    itemInput.placeholder = "Artikel";
    itemInput.setAttribute("aria-label", "Artikel");

    const costInput = document.createElement("input");
    costInput.type = "number";
    costInput.step = "0.01";
    costInput.inputMode = "decimal";
    costInput.value = row.cost === "" ? "" : Number(row.cost).toFixed(2);
    costInput.placeholder = "Pris";
    costInput.setAttribute("aria-label", "Pris");
    costInput.addEventListener("input", updateReceiptTotal);

    itemInput.addEventListener("input", updateReceiptTotal);

    const sharedInput = document.createElement("input");
    sharedInput.type = "checkbox";
    sharedInput.className = "shared-checkbox";
    sharedInput.setAttribute("aria-label", "Dela mellan alla");
    sharedInput.checked = row.shared === true;

    const sharedLabel = document.createElement("label");
    sharedLabel.className = "shared-label";
    sharedLabel.append(sharedInput, document.createTextNode("Dela"));

    const removeButton = document.createElement("button");
    removeButton.type = "button";
    removeButton.textContent = "×";
    removeButton.setAttribute("aria-label", "Ta bort rad");
    removeButton.addEventListener("click", () => {
        rowElement.remove();
        updateReceiptTotal();
    });

    rowElement.append(itemInput, costInput, sharedLabel, removeButton);
    receiptRows.append(rowElement);
    updateReceiptTotal();
}

function parseAndDisplayCsv() {
    const rows = parseCsv(csvInput.value);
    receiptRows.replaceChildren();
    updateReceiptTotal();

    if (!rows.length) {
        setStatus(parseStatus, "Ingen giltig CSV hittades.", true);
        return;
    }

    for (const row of rows) {
        addReceiptRow(row);
    }
    setStatus(parseStatus, `${rows.length} ${rows.length === 1 ? "rad" : "rader"} tolkades.`);
}

receiptPayer.addEventListener("change", updateReceiptTotal);

function isConfigured() {
    return Boolean(
        config.url &&
        config.anonKey &&
        !config.url.includes("your-project") &&
        !config.anonKey.includes("your-anon")
    );
}

async function saveReceiptRows() {
    if (!isConfigured()) {
        setStatus(saveStatus, "Supabase är inte konfigurerat.", true);
        return;
    }

    if (!receiptPayer.value) {
        setStatus(saveStatus, "Välj vem som betalade hela kvittot.", true);
        receiptPayer.focus();
        return;
    }

    const rows = [...receiptRows.querySelectorAll(".receipt-row")].map((row) => {
        const inputs = row.querySelectorAll("input");
        return {
            name: inputs[0].value.trim(),
            amount: Number(inputs[1].value),
            Username: null,
            PaidBy: receiptPayer.value,
            is_shared: inputs[2].checked
        };
    }).filter((row) =>
        row.name &&
        Number.isFinite(row.amount)
    );

    if (!rows.length) {
        setStatus(saveStatus, "Lägg till minst en giltig rad.", true);
        return;
    }

    const savedRows = [];
    await retrievePresentPeople();
    for (const row of rows) {
        if (!row.is_shared) {
            savedRows.push(row);
            continue;
        }

        if (!presentPeople.length) {
            setStatus(saveStatus, "Välj närvarande personer i Inställningar.", true);
            saveButton.disabled = false;
            return;
        }

        const totalCents = Math.round(row.amount * 100);
        const baseCents = Math.floor(totalCents / presentPeople.length);
        const remainderCents = totalCents - baseCents * presentPeople.length;

        presentPeople.forEach((person, index) => {
            savedRows.push({
                name: row.name,
                amount: (baseCents + (index < remainderCents ? 1 : 0)) / 100,
                Username: person,
                PaidBy: receiptPayer.value,
                is_shared: true
            });
        });
    }

    saveButton.disabled = true;
    setStatus(saveStatus, "Sparar...");

    try {
        const response = await fetch(
            `${config.url}/rest/v1/ReceiptRows`,
            {
                method: "POST",
                headers: {
                    apikey: config.anonKey,
                    Authorization: `Bearer ${config.anonKey}`,
                    "Content-Type": "application/json",
                    Prefer: "return=minimal"
                },
                body: JSON.stringify(savedRows)
            }
        );

        if (!response.ok) {
            const text = await response.text();
            throw new Error(text || `Begäran misslyckades (${response.status})`);
        }

        window.location.href = "./index.html";
    } catch (error) {
        setStatus(saveStatus, error.message, true);
        saveButton.disabled = false;
    }
}

copyPromptButton.addEventListener("click", copyPrompt);
parseCsvButton.addEventListener("click", parseAndDisplayCsv);
addRowButton.addEventListener("click", () => addReceiptRow());
saveButton.addEventListener("click", saveReceiptRows);
retrievePresentPeople();
