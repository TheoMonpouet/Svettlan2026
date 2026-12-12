const config = window.SUPABASE_CONFIG || {};
const peopleList = document.querySelector("#people-list");
const saveButton = document.querySelector("#save-presence");
const statusElement = document.querySelector("#status");
const people = ["Théo", "Ralle", "Joel", "Dennis", "Andreas", "Edvin"];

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

function createPersonRow(person, present) {
    const label = document.createElement("label");
    label.className = "presence-person";

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.value = person;
    checkbox.checked = present;

    label.append(checkbox, document.createTextNode(person));
    peopleList.append(label);
}

async function retrievePresence() {
    if (!isConfigured()) {
        setStatus("Supabase är inte konfigurerat.", true);
        return;
    }

    setStatus("Laddar...");

    try {
        const response = await fetch(
            `${config.url}/rest/v1/PresentPeople?select=username,present&order=username.asc`,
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

        const rows = await response.json();
        peopleList.replaceChildren();

        for (const person of people) {
            const row = rows.find((item) => item.username === person);
            createPersonRow(person, row?.present === true);
        }

        setStatus("Närvaro hämtad.");
    } catch (error) {
        setStatus(error.message, true);
    }
}

async function savePresence() {
    if (!isConfigured()) {
        setStatus("Supabase är inte konfigurerat.", true);
        return;
    }

    const rows = [...peopleList.querySelectorAll(".presence-person")].map((label) => {
        const checkbox = label.querySelector("input");
        return {
            username: checkbox.value,
            present: checkbox.checked
        };
    });

    saveButton.disabled = true;
    setStatus("Sparar...");

    try {
        const response = await fetch(
            `${config.url}/rest/v1/PresentPeople`,
            {
                method: "POST",
                headers: {
                    apikey: config.anonKey,
                    Authorization: `Bearer ${config.anonKey}`,
                    "Content-Type": "application/json",
                    Prefer: "resolution=merge-duplicates,return=minimal"
                },
                body: JSON.stringify(rows)
            }
        );

        if (!response.ok) {
            throw new Error(`Kunde inte spara (${response.status})`);
        }

        setStatus("Närvaron sparades.");
    } catch (error) {
        setStatus(error.message, true);
    } finally {
        saveButton.disabled = false;
    }
}

saveButton.addEventListener("click", savePresence);
retrievePresence();
