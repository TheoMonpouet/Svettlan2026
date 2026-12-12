const config = window.SUPABASE_CONFIG || {};
const statusElement = document.querySelector("#status");
const groupsElement = document.querySelector("#person-groups");
const settlementsElement = document.querySelector("#settlements");
const settlementList = document.querySelector("#settlement-list");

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

function formatCost(amount) {
    return `${amount.toFixed(2).replace(".", ",")} kr`;
}

async function markPairPaid(debtor, payer, rowIds, button) {
    button.disabled = true;
    setStatus("Markerar betalningen som betald...");

    try {
        const response = await fetch(
            `${config.url}/rest/v1/ReceiptRows?id=in.(${rowIds.join(",")})&is_paid=eq.false`,
            {
                method: "PATCH",
                headers: {
                    apikey: config.anonKey,
                    Authorization: `Bearer ${config.anonKey}`,
                    "Content-Type": "application/json",
                    Prefer: "return=minimal"
                },
                body: JSON.stringify({ is_paid: true })
            }
        );

        if (!response.ok) {
            throw new Error(`Kunde inte markera som betald (${response.status})`);
        }

        await retrieveSummary();
    } catch (error) {
        setStatus(error.message, true);
        button.disabled = false;
    }
}

async function markSelfPaidRows(rows) {
    const selfPaidRows = rows.filter((row) =>
        row.Username &&
        row.PaidBy &&
        row.Username === row.PaidBy
    );

    if (!selfPaidRows.length) {
        renderSummary(rows);
        return;
    }

    setStatus("Markerar egna utlägg som betalda...");

    try {
        await Promise.all(selfPaidRows.map((row) =>
            fetch(
                `${config.url}/rest/v1/ReceiptRows?id=eq.${encodeURIComponent(row.id)}`,
                {
                    method: "PATCH",
                    headers: {
                        apikey: config.anonKey,
                        Authorization: `Bearer ${config.anonKey}`,
                        "Content-Type": "application/json",
                        Prefer: "return=minimal"
                    },
                    body: JSON.stringify({ is_paid: true })
                }
            ).then((response) => {
                if (!response.ok) {
                    throw new Error(`Kunde inte uppdatera rad (${response.status})`);
                }
            })
        ));

        const remainingRows = rows.filter((row) =>
            !selfPaidRows.some((selfRow) => selfRow.id === row.id)
        );
        renderSummary(remainingRows);
    } catch (error) {
        setStatus(error.message, true);
        renderSummary(rows);
    }
}

async function retrieveSummary() {
    if (!isConfigured()) {
        setStatus("Lägg till Supabase-URL och nyckel i supabase-config.js.", true);
        return;
    }

    setStatus("Laddar sammanställning...");

    try {
        const response = await fetch(
            `${config.url}/rest/v1/ReceiptRows?select=id,name,amount,Username,PaidBy,is_paid,is_shared&is_paid=eq.false&order=created_at.desc`,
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

        await markSelfPaidRows(await response.json());
    } catch (error) {
        setStatus(error.message, true);
    }
}

function renderSummary(rows) {
    groupsElement.replaceChildren();
    settlementList.replaceChildren();
    settlementsElement.hidden = true;

    if (!rows.length) {
        setStatus("Inga tilldelade kvittorader hittades.");
        return;
    }

    const grouped = new Map();
    const directObligations = new Map();
    for (const row of rows) {
        const person = row.Username || "(Ej tilldelad)";
        const payer = row.PaidBy;
        const amount = Number(row.amount);

        if (person !== "(Ej tilldelad)" && payer && person === payer) {
            continue;
        }

        if (!grouped.has(person)) {
            grouped.set(person, { payerGroups: new Map(), total: 0 });
        }

        if (Number.isFinite(amount)) {
            const personGroup = grouped.get(person);
            const payerName = payer || "(Okänd betalare)";

            if (!personGroup.payerGroups.has(payerName)) {
                personGroup.payerGroups.set(payerName, {
                    items: [],
                    total: 0
                });
            }

            const payerGroup = personGroup.payerGroups.get(payerName);
            payerGroup.items.push({
                name: row.name || "(Inget namn)",
                amount
            });
            payerGroup.total += amount;
            personGroup.total += amount;

            if (
                person !== "(Ej tilldelad)" &&
                payer &&
                person !== payer
            ) {
                if (!directObligations.has(person)) {
                    directObligations.set(person, new Map());
                }

                const personObligations = directObligations.get(person);
                const existing = personObligations.get(payer) || {
                    amount: 0,
                    rowIds: new Set()
                };
                existing.amount += amount;
                existing.rowIds.add(row.id);
                personObligations.set(payer, existing);
            }
        }
    }

    setStatus(`${rows.length} kvittorader hittades.`);

    for (const [person, group] of grouped) {
        const section = document.createElement("section");
        section.className = "person-group";

        const heading = document.createElement("div");
        heading.className = "person-heading";

        const name = document.createElement("h2");
        name.textContent = person;

        const total = document.createElement("p");
        total.textContent = `Total: ${formatCost(group.total)}`;

        heading.append(name, total);

        const payerGroups = document.createElement("div");
        payerGroups.className = "payer-groups";

        for (const [payer, payerGroup] of group.payerGroups) {
            const subgroup = document.createElement("section");
            subgroup.className = "payer-subgroup";

            const subgroupHeading = document.createElement("div");
            subgroupHeading.className = "payer-subgroup-heading";

            const payerLabel = document.createElement("h3");
            payerLabel.textContent = `Betala till ${payer}`;

            const payerTotal = document.createElement("p");
            payerTotal.textContent = formatCost(payerGroup.total);

            subgroupHeading.append(payerLabel, payerTotal);

            const items = document.createElement("div");
            items.className = "summary-items";

            for (const item of payerGroup.items) {
                const itemRow = document.createElement("div");
                itemRow.className = "summary-row";

                const itemName = document.createElement("span");
                itemName.textContent = item.name;

                const itemAmount = document.createElement("span");
                itemAmount.textContent = formatCost(item.amount);

                itemRow.append(itemName, itemAmount);
                items.append(itemRow);
            }

            subgroup.append(subgroupHeading, items);
            payerGroups.append(subgroup);
        }

        section.append(heading, payerGroups);
        groupsElement.append(section);
    }

    for (const [debtor, payerObligations] of directObligations) {
        for (const [payer, obligation] of payerObligations) {
            if (obligation.amount <= 0.004) continue;

            settlementsElement.hidden = false;

            const settlement = document.createElement("div");
            settlement.className = "settlement-row";

            const details = document.createElement("span");
            details.textContent = `${debtor} ska betala ${payer}`;

            const actions = document.createElement("div");
            actions.className = "settlement-actions";

            const cost = document.createElement("strong");
            cost.textContent = formatCost(obligation.amount);

            const paidButton = document.createElement("button");
            paidButton.type = "button";
            paidButton.className = "paid-button";
            paidButton.textContent = "Betald";
            paidButton.addEventListener("click", () =>
                markPairPaid(
                    debtor,
                    payer,
                    [...obligation.rowIds],
                    paidButton
                )
            );

            actions.append(cost, paidButton);
            settlement.append(details, actions);
            settlementList.append(settlement);
        }
    }

    if (!settlementList.children.length) {
        const settlement = document.createElement("div");
        settlement.className = "settlement-row";
        settlement.textContent = "Inga betalningar behöver göras.";
        settlementList.append(settlement);
    }
}

retrieveSummary();
