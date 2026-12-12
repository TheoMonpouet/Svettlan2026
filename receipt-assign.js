const config = window.SUPABASE_CONFIG || {};
const dateFilter = document.querySelector("#date-filter");
const rowsElement = document.querySelector("#receipt-rows");
const statusElement = document.querySelector("#status");
const addRowButton = document.querySelector("#add-row");

const people = ["Théo", "Ralle", "Joel", "Dennis", "Andreas", "Edvin"];
let presentPeople = [...people];
let allRows = [];
const updateTimers = new Map();
const pendingPatches = new Map();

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
            renderRows();
        }
    } catch (error) {
        presentPeople = [...people];
    }
}

function setDefaultDateFilter() {
    const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const localValue = new Date(
        cutoff.getTime() - cutoff.getTimezoneOffset() * 60 * 1000
    ).toISOString().slice(0, 16);
    dateFilter.value = localValue;
}

async function retrieveRows() {
    if (!isConfigured()) {
        setStatus("Lägg till Supabase-URL och nyckel i supabase-config.js.", true);
        return;
    }

    setStatus("Laddar kvittorader...");

    try {
        const response = await fetch(
            `${config.url}/rest/v1/ReceiptRows?select=*&order=created_at.desc`,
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

        allRows = await response.json();
        renderRows();
    } catch (error) {
        setStatus(error.message, true);
    }
}

function createUsernameSelect(selectedUsername) {
    const select = document.createElement("select");
    select.setAttribute("aria-label", "Tilldela person");

    const unassigned = document.createElement("option");
    unassigned.value = "";
    unassigned.textContent = "Ej tilldelad";
    unassigned.selected = !selectedUsername;
    select.append(unassigned);

    for (const person of presentPeople) {
        const option = document.createElement("option");
        option.value = person;
        option.textContent = person;
        option.selected = person === selectedUsername;
        select.append(option);
    }

    return select;
}

function createManualPayerSelect(selectedPayer) {
    const select = document.createElement("select");
    select.setAttribute("aria-label", "Vem betalade");

    const unassigned = document.createElement("option");
    unassigned.value = "";
    unassigned.textContent = "Välj betalare";
    unassigned.selected = !selectedPayer;
    select.append(unassigned);

    for (const person of presentPeople) {
        const option = document.createElement("option");
        option.value = person;
        option.textContent = person;
        option.selected = person === selectedPayer;
        select.append(option);
    }

    return select;
}

async function updateRow(id, patch) {
    try {
        const response = await fetch(
            `${config.url}/rest/v1/ReceiptRows?id=eq.${encodeURIComponent(id)}`,
            {
                method: "PATCH",
                headers: {
                    apikey: config.anonKey,
                    Authorization: `Bearer ${config.anonKey}`,
                    "Content-Type": "application/json",
                    Prefer: "return=minimal"
                },
                body: JSON.stringify(patch)
            }
        );

        if (!response.ok) {
            throw new Error(`Kunde inte spara (${response.status})`);
        }

        setStatus("Ändringen sparades.");
    } catch (error) {
        setStatus(error.message, true);
    }
}

async function deleteRow(id) {
    clearTimeout(updateTimers.get(id));
    updateTimers.delete(id);
    pendingPatches.delete(id);

    try {
        const response = await fetch(
            `${config.url}/rest/v1/ReceiptRows?id=eq.${encodeURIComponent(id)}`,
            {
                method: "DELETE",
                headers: {
                    apikey: config.anonKey,
                    Authorization: `Bearer ${config.anonKey}`,
                    Prefer: "return=minimal"
                }
            }
        );

        if (!response.ok) {
            throw new Error(`Kunde inte ta bort (${response.status})`);
        }

        allRows = allRows.filter((row) => row.id !== id);
        renderRows();
        setStatus("Raden togs bort.");
    } catch (error) {
        setStatus(error.message, true);
    }
}

async function addRow() {
    if (!isConfigured()) {
        setStatus("Lägg till Supabase-URL och nyckel i supabase-config.js.", true);
        return;
    }

    addRowButton.disabled = true;
    setStatus("Lägger till rad...");
    try {
        const insertPayload = {
            name: "",
            amount: 0,
            Username: null,
            PaidBy: null,
            is_manual: true
        };

        let response = await fetch(
            `${config.url}/rest/v1/ReceiptRows`,
            {
                method: "POST",
                headers: {
                    apikey: config.anonKey,
                    Authorization: `Bearer ${config.anonKey}`,
                    "Content-Type": "application/json",
                    Prefer: "return=representation"
                },
                body: JSON.stringify(insertPayload)
            }
        );

        if (!response.ok) {
            const errorText = await response.text();
            if (errorText.includes("is_manual") || errorText.includes("schema cache")) {
                response = await fetch(
                    `${config.url}/rest/v1/ReceiptRows`,
                    {
                        method: "POST",
                        headers: {
                            apikey: config.anonKey,
                            Authorization: `Bearer ${config.anonKey}`,
                            "Content-Type": "application/json",
                            Prefer: "return=representation"
                        },
                        body: JSON.stringify({
                            name: "",
                            amount: 0,
                            Username: null,
                            PaidBy: null
                        })
                    }
                );
                if (!response.ok) {
                    throw new Error(await response.text());
                }
            } else {
                throw new Error(errorText);
            }
        }

        const createdRows = await response.json();
        if (createdRows.length) {
            allRows.unshift(createdRows[0]);
            renderRows();
        }
        setStatus("Raden lades till.");
    } catch (error) {
        setStatus(error.message, true);
    } finally {
        addRowButton.disabled = false;
    }
}

function scheduleUpdate(id, patch, statusMessage = "Sparar...") {
    clearTimeout(updateTimers.get(id));
    setStatus(statusMessage);

    const accumulatedPatch = {
        ...(pendingPatches.get(id) || {}),
        ...patch
    };
    pendingPatches.set(id, accumulatedPatch);

    const timer = window.setTimeout(() => {
        updateTimers.delete(id);
        updateRow(id, accumulatedPatch);
        pendingPatches.delete(id);
    }, 450);
    updateTimers.set(id, timer);
}

function renderRows() {
    rowsElement.replaceChildren();

    const cutoff = dateFilter.value
        ? new Date(dateFilter.value).getTime()
        : 0;
    const visibleRows = allRows.filter((row) =>
        row.is_paid !== true &&
        row.is_shared !== true &&
        (
            row.Username == null ||
            row.PaidBy == null ||
            (
                row.created_at &&
                new Date(row.created_at).getTime() >= cutoff
            )
        )
    );

    if (!visibleRows.length) {
        setStatus("Inga kvittorader behöver visas.");
        return;
    }

    setStatus(`${visibleRows.length} kvittorader hittades.`);

    const payerGroups = new Map();
    for (const row of visibleRows) {
        const payerName = row.PaidBy || "Ej vald betalare";
        if (!payerGroups.has(payerName)) {
            payerGroups.set(payerName, []);
        }
        payerGroups.get(payerName).push(row);
    }

    for (const [payerName, rows] of payerGroups) {
        const group = document.createElement("section");
        group.className = "payer-group";

        const heading = document.createElement("h2");
        heading.className = "payer-group-heading";
        heading.textContent = `Betald av ${payerName}`;
        group.append(heading);

        const groupRows = document.createElement("div");
        groupRows.className = "payer-group-rows";

        for (const row of rows) {
        const rowElement = document.createElement("article");
        rowElement.className = "receipt-row";

        const nameInput = document.createElement("input");
        nameInput.type = "text";
        nameInput.value = row.name || "";
        nameInput.setAttribute("aria-label", "Artikel");
        nameInput.addEventListener("input", () => {
            scheduleUpdate(row.id, { name: nameInput.value.trim() });

            const selectedRow = allRows.find((item) => item.id === row.id);
            if (selectedRow) {
                selectedRow.name = nameInput.value;
            }
        });

        const amountInput = document.createElement("input");
        amountInput.type = "number";
        amountInput.step = "0.01";
        amountInput.inputMode = "decimal";
        amountInput.value = row.amount == null ? "" : Number(row.amount).toFixed(2);
        amountInput.setAttribute("aria-label", "Belopp");
        amountInput.addEventListener("input", () => {
            const amount = Number(amountInput.value);
            if (Number.isFinite(amount)) {
                scheduleUpdate(row.id, { amount });
            }
        });

        const usernameSelect = createUsernameSelect(row.Username);
        usernameSelect.addEventListener("change", () => {
            const patch = {
                Username: usernameSelect.value === "" ? null : usernameSelect.value
            };

            const selectedRow = allRows.find((item) => item.id === row.id);
            if (selectedRow) {
                selectedRow.Username = patch.Username;
            }
            scheduleUpdate(row.id, patch);
        });

        let paidBySelect = null;
        if (row.is_manual || row.PaidBy == null) {
            paidBySelect = createManualPayerSelect(row.PaidBy);
            paidBySelect.addEventListener("change", () => {
                const patch = {
                    PaidBy: paidBySelect.value === "" ? null : paidBySelect.value
                };

                const selectedRow = allRows.find((item) => item.id === row.id);
                if (selectedRow) {
                    selectedRow.PaidBy = patch.PaidBy;
                }
                scheduleUpdate(row.id, patch);
            });
        }

        const deleteButton = document.createElement("button");
        deleteButton.type = "button";
        deleteButton.textContent = "×";
        deleteButton.setAttribute("aria-label", "Ta bort rad");
        deleteButton.addEventListener("click", () => deleteRow(row.id));

        if (paidBySelect) {
            rowElement.classList.add("is-manual");
            rowElement.append(nameInput, amountInput, usernameSelect, paidBySelect, deleteButton);
        } else {
            rowElement.append(nameInput, amountInput, usernameSelect, deleteButton);
        }
            groupRows.append(rowElement);
        }

        group.append(groupRows);
        rowsElement.append(group);
    }
}

dateFilter.addEventListener("change", renderRows);
addRowButton.addEventListener("click", addRow);
setDefaultDateFilter();
Promise.all([retrievePresentPeople(), retrieveRows()]);

if (isConfigured() && window.supabase) {
    const realtimeClient = window.supabase.createClient(config.url, config.anonKey);
    realtimeClient
        .channel("receipt-assignment-edits")
        .on(
            "postgres_changes",
            {
                event: "*",
                schema: "public",
                table: "ReceiptRows"
            },
            () => retrieveRows()
        )
        .subscribe();
}
