const config = window.SUPABASE_CONFIG || {};
const statusElement = document.querySelector("#status");
const rowsElement = document.querySelector("#all-rows");
const purgeButton = document.querySelector("#purge-all");
const sortNameButton = document.querySelector("#sort-name");
const sortDateButton = document.querySelector("#sort-date");
let allRows = [];
let sortMode = "date";
let purgePressCount = 0;
let purgeResetTimeout;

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

async function retrieveAllRows() {
    if (!isConfigured()) {
        setStatus("Lägg till Supabase-URL och nyckel i supabase-config.js.", true);
        return;
    }

    setStatus("Laddar...");

    try {
        const response = await fetch(
            `${config.url}/rest/v1/${encodeURIComponent(config.table)}?select=*&order=datetimeinsert.desc`,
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

function renderRows() {
        rowsElement.replaceChildren();

        if (!allRows.length) {
            setStatus("");
            purgeButton.hidden = true;
            return;
        }

        purgeButton.hidden = false;
        setStatus(`${allRows.length} ${allRows.length === 1 ? "rad" : "rader"} hittades.`);

        const rows = [...allRows];

        if (sortMode === "name") {
            rows.sort((left, right) => {
                const nameComparison =
                    (left.Name || "").localeCompare(right.Name || "", "sv");

                if (nameComparison !== 0) {
                    return nameComparison;
                }

                return new Date(right.datetimeinsert || 0) -
                    new Date(left.datetimeinsert || 0);
            });

            let currentName = null;
            let currentGroup = null;

            for (const row of rows) {
                const rowName = row.Name || "(Inget namn)";

                if (rowName !== currentName) {
                    currentName = rowName;
                    currentGroup = document.createElement("section");
                    currentGroup.className = "name-group";

                    const header = document.createElement("h2");
                    header.className = "name-header";
                    header.textContent = rowName;
                    currentGroup.append(header);
                    rowsElement.append(currentGroup);
                }

                const article = document.createElement("article");
                article.className = "data-row";

                const doneMark = document.createElement("span");
                doneMark.className = `done-mark${row.IsDone ? " is-done" : ""}`;
                doneMark.textContent = row.IsDone ? "✓" : "";
                doneMark.setAttribute("aria-label", row.IsDone ? "Klar" : "Ej klar");

                const text = document.createElement("p");
                text.textContent = row.text || "";

                const dates = document.createElement("div");
                dates.className = "row-dates";

                const inserted = document.createElement("span");
                inserted.textContent = row.datetimeinsert
                    ? `Tillagd: ${new Date(row.datetimeinsert).toLocaleString("sv-SE")}`
                    : "Tillagd: Okänd tid";

                const completed = document.createElement("span");
                completed.textContent = row.datetimemarkedasdone
                    ? `Klar: ${new Date(row.datetimemarkedasdone).toLocaleString("sv-SE")}`
                    : "Klar: Ej klar";

                dates.append(inserted, completed);
                article.append(doneMark, text, dates);
                currentGroup.append(article);
            }
            return;
        } else {
            rows.sort((left, right) =>
                new Date(right.datetimeinsert || 0) - new Date(left.datetimeinsert || 0)
            );
        }

        for (const row of rows) {
            const article = document.createElement("article");
            article.className = "data-row";

            const doneMark = document.createElement("span");
            doneMark.className = `done-mark${row.IsDone ? " is-done" : ""}`;
            doneMark.textContent = row.IsDone ? "✓" : "";
            doneMark.setAttribute("aria-label", row.IsDone ? "Klar" : "Ej klar");

            const name = document.createElement("strong");
            name.textContent = row.Name || "(Inget namn)";

            const text = document.createElement("p");
            text.textContent = row.text || "";

            const dates = document.createElement("div");
            dates.className = "row-dates";

            const inserted = document.createElement("span");
            inserted.textContent = row.datetimeinsert
                ? `Tillagd: ${new Date(row.datetimeinsert).toLocaleString("sv-SE")}`
                : "Tillagd: Okänd tid";

            const completed = document.createElement("span");
            completed.textContent = row.datetimemarkedasdone
                ? `Klar: ${new Date(row.datetimemarkedasdone).toLocaleString("sv-SE")}`
                : "Klar: Ej klar";

            dates.append(inserted, completed);
            article.append(doneMark, name, text, dates);
            rowsElement.append(article);
        }
}

function resetPurgeConfirmation() {
    purgePressCount = 0;
    purgeButton.textContent = "Ta bort allt permanent";
    clearTimeout(purgeResetTimeout);
}

async function purgeAllRows() {
    purgePressCount += 1;
    clearTimeout(purgeResetTimeout);
    purgeResetTimeout = window.setTimeout(resetPurgeConfirmation, 5000);

    if (purgePressCount < 5) {
        purgeButton.textContent =
            `Bekräfta permanent borttagning (${purgePressCount}/5)`;
        return;
    }

    resetPurgeConfirmation();
    setStatus("Tar bort alla poster permanent...");

    try {
        const response = await fetch(
            `${config.url}/rest/v1/${encodeURIComponent(config.table)}?id=not.is.null`,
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
            throw new Error(`Begäran misslyckades (${response.status})`);
        }

        await retrieveAllRows();
    } catch (error) {
        setStatus(error.message, true);
    }
}

purgeButton.addEventListener("click", purgeAllRows);
sortNameButton.addEventListener("click", () => {
    sortMode = "name";
    sortNameButton.classList.add("active");
    sortDateButton.classList.remove("active");
    renderRows();
});
sortDateButton.addEventListener("click", () => {
    sortMode = "date";
    sortDateButton.classList.add("active");
    sortNameButton.classList.remove("active");
    renderRows();
});
retrieveAllRows();
