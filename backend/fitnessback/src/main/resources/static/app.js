const $ = selector => document.querySelector(selector);
let token;
let guestMode = false;
let editing;
let activePlan;
let editingSession;

const sessionChanges = new BroadcastChannel('fitness-session');
sessionChanges.onmessage = () => {
    document.body.replaceChildren();
    location.reload();
};
window.addEventListener('pageshow', event => {
    if (event.persisted) location.reload();
});

async function request(path, method = 'GET', data) {
    const headers = {};
    if (token) headers['X-CSRF-TOKEN'] = token;
    const form = data instanceof URLSearchParams;
    if (data && !form) headers['Content-Type'] = 'application/json';
    const response = await fetch('/api/' + path, {
        method, headers, body: form ? data : JSON.stringify(data)
    });
    if (!response.ok) {
        if ([401, 403].includes(response.status) && path !== 'login') location.reload();
        if (path === 'guest' && response.status === 404 && !data.username) return false;
        throw new Error({
            401: 'Check your username and password.',
            409: ['register','guest'].includes(path) ? 'Username taken. Pick a different name.' : 'Session already completed or skipped. Reload to see changes.',
            400: 'Check the entered values.',
            404: 'Workout unavailable.'
        }[response.status] || 'Request failed.');
    }
    if (response.status === 200) return response.json();
}

function run(action) {
    $('#message').textContent = '';
    action().catch(error => $('#message').textContent = error.message);
}

let historyItems = [];
let savedRoutines = [];
const key = name => name.trim().toLowerCase();

function showPrevious(row) {
    const exercise = key(row.querySelector('input').value);
    const last = historyItems.find(item => item.id !== editing && item.date <= $('#date').value &&
        item.sets.some(set => key(set.exercise) === exercise));
    const matches = last?.sets.filter(set => key(set.exercise) === exercise);
    row.querySelector('small').textContent = last
        ? ' Last on ' + last.date + ': ' + matches.map(set => set.reps + ' × ' + set.weightKg + ' kg').join(', ')
        : '';
}

function addSet(set = {}, after) {
    const row = $('template').content.firstElementChild.cloneNode(true);
    const [exercise, reps, weight] = row.querySelectorAll('input');
    exercise.value = set.exercise ?? '';
    reps.value = set.reps ?? '';
    weight.value = set.weightKg ?? 0;
    row.querySelector('button').onclick = () => {
        if ($('#sets').childElementCount > 1) row.remove();
    };
    exercise.oninput = () => showPrevious(row);
    row.querySelector('.copy').onclick = () => {
        addSet({exercise: exercise.value, reps: reps.value, weightKg: weight.value}, row);
    };
    if (after) after.after(row);
    else $('#sets').append(row);
    showPrevious(row);
}

function edit(item) {
    editingSession = item?.plannedId;
    $('#saveWorkout').textContent = editingSession ? 'Save this session' : 'Save workout';
    editing = item?.id;
    activePlan = item?.scheduleId;
    $('#date').max = activePlan ? localDay() : '';
    $('#plannedSession').textContent = activePlan ? 'Linked to your planner. Saving logs this session.' : '';
    $('#heading').textContent = item ? 'Edit workout' : 'New workout';
    $('#title').value = item?.name ?? '';
    const now = new Date();
    $('#date').value = item?.date ?? new Date(now - now.getTimezoneOffset() * 60000).toISOString().slice(0,10);
    $('#sets').replaceChildren();
    (item?.sets ?? [{}]).forEach(set => addSet(set));
}

function renderHistory() {
    const selected = $('#filter').value;
    showProgress(selected);
    const items = historyItems.filter(item => !selected ||
        item.sets.some(set => key(set.exercise) === selected));
    const sets = items.flatMap(item => item.sets)
        .filter(set => !selected || key(set.exercise) === selected);
    let volume = 0;
    let best = 0;
    let reps = 0;
    for (const set of sets) {
        volume += set.reps * set.weightKg;
        best = Math.max(best, set.weightKg);
        reps += set.reps;
    }
    $('#stats').textContent = items.length + ' workouts · ' + sets.length + ' sets · ' +
        reps + ' reps · ' + volume.toFixed(2) + ' kg lifted' +
        (selected ? ' · Heaviest set: ' + best + ' kg' : '');
    $('#history').replaceChildren();
    if (!items.length) $('#history').textContent = 'No matching workouts yet.';
    for (const item of items) {
        const section = document.createElement('section');
        const heading = document.createElement('h3');
        heading.textContent = item.date + ' · ' + item.name;
        section.append(heading);
        for (const set of item.sets) {
            const line = document.createElement('div');
            line.textContent = set.exercise + ' — ' + set.reps + ' reps × ' + set.weightKg + ' kg';
            section.append(line);
        }
        const change = document.createElement('button');
        change.textContent = 'Edit';
        change.onclick = () => {
            edit(item);
            $('#title').focus();
        };
        const remove = document.createElement('button');
        remove.textContent = 'Delete';
        remove.onclick = () => run(async () => {
            if (!confirm('Delete ' + item.name + '?')) return;
            await request('workouts/' + item.id, 'DELETE');
            if (editing === item.id) edit();
            await refresh();
        });
        const repeat = document.createElement('button');
        repeat.textContent = 'Repeat today';
        repeat.onclick = () => startCopy(item);
        section.append(change, repeat, remove);
        $('#history').append(section);
    }
}

$('#auth').onsubmit = event => {
    event.preventDefault();
    const fields = new URLSearchParams(new FormData(event.target));
    run(async () => {
        if (guestMode) {
            await request('guest','POST',{username: fields.get('username')});
            sessionChanges.postMessage('created');
            location.reload();
            return;
        }
        if (event.submitter.value === 'register') {
            await request('register', 'POST', Object.fromEntries(fields));
        }
        await request('login', 'POST', fields);
        sessionChanges.postMessage('login');
        location.reload();
    });
};

$('#logout').onclick = () => run(async () => {
    await request('logout', 'POST');
    sessionChanges.postMessage('logout');
    location.reload();
});
$('#add').onclick = () => addSet();
$('#cancel').onclick = () => edit();
$('#workout').onsubmit = event => {
    event.preventDefault();
    const sets = Array.from($('#sets').children, row => {
        const [exercise, reps, weight] = row.querySelectorAll('input');
        return {exercise: exercise.value, reps: reps.valueAsNumber, weightKg: weight.valueAsNumber};
    });
    const routine = event.submitter.value === 'routine';
    if (routine && !$('#workout').reportValidity()) return;
    run(async () => {
        if (editingSession && !routine) {
            const date = $('#date').value;
            await request('schedule/' + editingSession, 'PUT', {name: $('#title').value, date, sets});
            mondayShown = mondayFor(date);
            edit();
            await loadWeek();
            $('#message').textContent = 'Updated this session only.';
            $('#weekCount').scrollIntoView();
            return;
        }
        if (routine) {
            await request('routines', 'POST', {name: $('#title').value, sets});
            await loadRoutines();
            $('#message').textContent = 'Routine saved.';
            return;
        }
        const path = activePlan ? 'workouts?scheduleId=' + activePlan : 'workouts';
        await request(editing ? 'workouts/' + editing : path, editing ? 'PUT' : 'POST',
            {name: $('#title').value, date: $('#date').value, sets});
        edit();
        await refresh();
    });
};

function startCopy(item) {
    edit({name: item.name, sets: item.sets});
    $('#title').focus();
}

async function loadRoutines() {
    const routines = await request('routines');
    savedRoutines = routines;
    updateRoutineChoices();
    rebuildLibrary();
    $('#routines').replaceChildren();
    if (!routines.length) $('#routines').textContent = 'Fill in a workout and save it as a routine to reuse it.';
    for (const routine of routines) {
        const line = document.createElement('p');
        const start = document.createElement('button');
        start.textContent = 'Start ' + routine.name;
        start.onclick = () => startCopy(routine);
        const remove = document.createElement('button');
        remove.textContent = 'Delete routine';
        remove.onclick = () => run(async () => {
            if (!confirm('Delete routine ' + routine.name + '?')) return;
            await request('routines/' + routine.id, 'DELETE');
            await loadRoutines();
        });
        line.append(start, ' ' + routine.sets.length + ' sets ', remove);
        $('#routines').append(line);
    }
}

async function refresh() {
    historyItems = await request('workouts');
    await loadWeek();
    rebuildLibrary();
    const monday = new Date();
    monday.setHours(0, 0, 0, 0);
    monday.setDate(monday.getDate() - (monday.getDay() + 6) % 7);
    const today = new Date();
    const week = historyItems.filter(item => {
        const day = new Date(item.date + 'T00:00:00');
        return day >= monday && day <= today;
    });
    const days = new Set(week.map(item => item.date));
    $('#week').textContent = 'Since Monday: ' + days.size + ' training days · ' + week.length + ' workouts';
}

$('#filter').onchange = renderHistory;
$('#date').onchange = () => Array.from($('#sets').children).forEach(showPrevious);
let timer;
$('#start').onclick = () => {
    if (!$('#seconds').reportValidity()) return;
    clearInterval(timer);
    const end = Date.now() + $('#seconds').valueAsNumber * 1000;
    function tick() {
        const left = Math.ceil((end - Date.now()) / 1000);
        $('#remaining').textContent = left > 0 ? left + ' s' : 'Rest complete';
        if (left <= 0) clearInterval(timer);
    }
    timer = setInterval(tick, 250);
    tick();
};
$('#stop').onclick = () => {
    clearInterval(timer);
    $('#remaining').textContent = '';
};

run(async () => {
    const session = await request('session');
    token = session.token;
    guestMode = session.mode === 'guest';
    if (guestMode && !session.username) {
        const restored = await request('guest','POST',{});
        if (restored !== false) {
            location.reload();
            return;
        }
    }
    if (!guestMode) {
        $('#deviceHint').hidden = true;
        $('#passwordFields').hidden = false;
        $('#auth').elements.password.disabled = false;
        $('#auth').elements.password.required = true;
        $('#begin').textContent = 'Log in';
        $('#logout').hidden = false;
    }
    if (!session.username) {
        $('#auth').hidden = false;
        return;
    }
    $('#username').textContent = session.username;
    $('main').hidden = false;
    edit();
    await loadCatalog();
    await Promise.all([refresh(), loadRoutines()]);
});
