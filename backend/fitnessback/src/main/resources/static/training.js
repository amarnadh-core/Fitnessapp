let catalog = [];
let exercises = new Map();

async function loadCatalog() {
    catalog = await request("training/catalog");
    for (const [field, selector] of [['muscle', '#muscle'], ['equipment', '#equipment']]) {
        const options = new Set(catalog.map(entry => entry[field]));
        $(selector).add(new Option('All', ''));
        for (const option of [...options].sort()) $(selector).add(new Option(option, option));
        $(selector).add(new Option('Other', 'Other'));
    }
}

function rebuildLibrary() {
    exercises.clear();
    for (const item of catalog) exercises.set(key(item.name), item);
    for (const item of [...historyItems, ...savedRoutines]) {
        for (const set of item.sets) {
            const id = key(set.exercise);
            if (!exercises.has(id)) {
                exercises.set(id, {name: set.exercise.trim(), muscle: 'Other', equipment: 'Other'});
            }
        }
    }
    const selected = $('#filter').value;
    $('#filter').replaceChildren(new Option('All exercises', ''));
    $('#exercises').replaceChildren();
    const names = [...exercises.values()].map(entry => entry.name).sort();
    for (const name of names) {
        $('#filter').add(new Option(name, key(name)));
        $('#exercises').append(new Option(name, name));
    }
    if (exercises.has(selected)) $('#filter').value = selected;
    renderLibrary();
    renderHistory();
}

function renderLibrary() {
    const list = $('#library');
    list.replaceChildren();
    const search = key($('#search').value);
    for (const [id, entry] of exercises) {
        if (!id.includes(search)) continue;
        if ($('#muscle').value && $('#muscle').value !== entry.muscle) continue;
        if ($('#equipment').value && $('#equipment').value !== entry.equipment) continue;
        const line = document.createElement('div');
        const use = document.createElement('button');
        use.textContent = 'Add to workout';
        use.onclick = () => {
            const empty = Array.from($('#sets').children).find(row => !row.querySelector('input').value.trim());
            if (empty) {
                empty.querySelector('input').value = entry.name;
                showPrevious(empty);
            } else {
                addSet({exercise: entry.name});
            }
            (empty ?? $('#sets').lastElementChild).querySelectorAll('input')[1].focus();
        };
        const view = document.createElement('button');
        view.textContent = 'Progress';
        view.onclick = () => {
            $('#filter').value = id;
            renderHistory();
            $('#filter').focus();
        };
        line.append(entry.name + ' · ' + entry.muscle + ' · ' + entry.equipment + ' ', use, view);
        list.append(line);
    }
    if (!list.childElementCount) list.textContent = 'No matching exercises.';
}
$('#search').oninput = renderLibrary;
$('#muscle').onchange = renderLibrary;
$('#equipment').onchange = renderLibrary;

function dailyResults(items, selected) {
    const days = new Map();
    for (const item of items) {
        for (const set of item.sets) {
            if (key(set.exercise) !== selected) continue;
            const day = days.get(item.date) ?? {
                date: item.date, weight: 0, reps: 0, volume: 0, total: 0, setVolume: 0
            };
            day.weight = Math.max(day.weight, set.weightKg);
            day.reps = Math.max(day.reps, set.reps);
            const lifted = Math.round(set.weightKg * 100) * set.reps / 100;
            day.setVolume = Math.max(day.setVolume, lifted);
            day.volume += lifted;
            day.total += set.reps;
            days.set(item.date, day);
        }
    }
    return [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
}

const number = new Intl.NumberFormat(undefined, {maximumFractionDigits: 2});

function showProgress(selected) {
    $('#progress').hidden = !selected;
    if (!selected) return;
    const days = dailyResults(historyItems, selected);
    $('#records').textContent = exercises.get(selected).name + ' · Personal records';
    $('#bests').replaceChildren();
    $('#daily').replaceChildren();
    $('#chart').hidden = !days.length;
    $('#trend').textContent = '';
    if (!days.length) {
        $('#records').textContent += ' · Log your first set to see results.';
        return;
    }
    for (const [field, label, unit] of [
        ['weight', 'Heaviest set', 'kg'], ['reps', 'Most reps in a set', 'reps'],
        ['setVolume', 'Highest single-set volume', 'kg'], ['volume', 'Highest daily volume', 'kg'],
        ['total', 'Most reps in a day', 'reps']
    ]) {
        const best = days.reduce((a, b) => b[field] > a[field] ? b : a);
        if (!best[field]) continue;
        const line = document.createElement('li');
        line.textContent = label + ': ' + number.format(best[field]) + ' ' + unit + ' · ' + best.date;
        $('#bests').append(line);
    }
    for (const day of days) {
        const row = $('#daily').insertRow();
        row.insertCell().textContent = day.date;
        for (const field of ['weight', 'reps', 'volume', 'total']) {
            row.insertCell().textContent = number.format(day[field]);
        }
    }
    drawChart(days);
}

function drawChart(days) {
    const field = $('#metric').value;
    const canvas = $('#chart');
    const ctx = canvas.getContext('2d');
    const first = days[0];
    const last = days.at(-1);
    const span = Date.parse(last.date) - Date.parse(first.date);
    const peak = days.reduce((max, day) => Math.max(max, day[field]), 0);
    const change = last[field] - first[field];
    const label = $('#metric').selectedOptions[0].text;
    canvas.setAttribute('aria-label', label + ' by date. Values listed under Daily results.');
    $('#trend').textContent = span
        ? label + ': ' + number.format(first[field]) + ' → ' + number.format(last[field]) +
          ' (change ' + number.format(change) + ')'
        : 'One training day logged. Log another date to compare.';
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.font = '14px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(number.format(peak), 110, 22);
    ctx.fillText('0', 110, 184);
    ctx.textAlign = 'left';
    ctx.fillText(first.date, 120, 208);
    if (span) ctx.fillText(last.date, 550, 208);
    ctx.strokeStyle = '#aaa';
    ctx.strokeRect(120, 18, 480, 162);
    ctx.strokeStyle = '#174b80';
    ctx.fillStyle = ctx.strokeStyle;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (const day of days) {
        const x = span ? 120 + 480 * (Date.parse(day.date) - Date.parse(first.date)) / span : 360;
        const y = 180 - 162 * day[field] / (peak || 1);
        ctx.lineTo(x, y);
        ctx.fillRect(x - 3, y - 3, 6, 6);
    }
    ctx.stroke();
}
$('#metric').onchange = () => showProgress($('#filter').value);
