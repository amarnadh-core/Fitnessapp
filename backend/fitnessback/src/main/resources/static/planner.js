function localDay(date = new Date()) {
    return new Date(date - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

function shiftDay(day, offset) {
    const date = new Date(day + 'T12:00:00');
    date.setDate(date.getDate() + offset);
    return localDay(date);
}

function mondayFor(day) {
    const weekday = new Date(day + 'T12:00:00').getDay();
    return shiftDay(day, -((weekday + 6) % 7));
}

let mondayShown = mondayFor(localDay());
let calendarVersion = 0;
$('#plannedDate').value = localDay();

function updateRoutineChoices() {
    const select = $('#plannedRoutine');
    const previous = select.value;
    select.replaceChildren();
    for (const routine of savedRoutines) select.add(new Option(routine.name, routine.id));
    if (!savedRoutines.length) select.add(new Option('Save a routine first', ''));
    else if (savedRoutines.some(item => String(item.id) === previous)) select.value = previous;
    $('#scheduleButton').disabled = !savedRoutines.length;
}

function actionButton(label, action) {
    const button = document.createElement('button');
    button.textContent = label;
    button.onclick = () => run(action);
    return button;
}

function planLine(plan, logged, today) {
    const line = document.createElement('div');
    if (plan.seriesId) line.append('Weekly · ' + plan.originalDate + ' · ');
    line.append(plan.name + ' · ' + plan.sets.length + (plan.sets.length === 1 ? ' set · ' : ' sets · '));
    if (logged) {
        line.append('Completed on ' + logged.date + ' ', actionButton('Edit log', async () => {
            edit(logged);
            $('#title').focus();
        }));
        return line;
    }
    const path = 'schedule/' + plan.id;
    const toggle = actionButton(plan.skipped ? 'Restore session' : 'Skip session', async () => {
        await request(path + '/skip', 'PUT', {skipped: !plan.skipped});
        if (activePlan === plan.id || editingSession === plan.id) edit();
        await loadWeek();
    });
    if (plan.skipped) {
        line.append('Skipped ', toggle);
        return line;
    }
    line.append(plan.scheduledDate < today ? 'Overdue ' : 'Scheduled ');
    if (plan.scheduledDate <= today) {
        line.append(actionButton('Start workout', async () => {
            edit({...plan, id: undefined, scheduleId: plan.id});
            $('#heading').textContent = 'Log ' + plan.name + ' · planned ' + plan.scheduledDate;
            $('#title').focus();
        }));
    }
    const date = document.createElement('input');
    date.type = 'date';
    date.value = plan.scheduledDate;
    date.required = true;
    date.setAttribute('aria-label', 'Move ' + plan.name + ' to');
    line.append(' ', date, actionButton('Move', async () => {
        if (!date.reportValidity()) return;
        await request('schedule/' + plan.id, 'PUT', {date: date.value});
        mondayShown = mondayFor(date.value);
        await loadWeek();
    }), actionButton('Edit session', async () => {
        edit({plannedId: plan.id, name: plan.name, date: plan.scheduledDate, sets: plan.sets});
        $('#heading').textContent = 'Edit session · ' + plan.scheduledDate;
        $('#plannedSession').textContent = 'Changes apply to this session only.';
        $('#title').focus();
    }), toggle);
    if (plan.seriesId) {
        line.append(actionButton('Stop weekly repeats', async () => {
            if (!confirm('Remove pending sessions in this series from ' + plan.originalDate +
                ' onward? Completed and skipped sessions will stay.')) return;
            await request('schedule/weekly/' + plan.seriesId + '?from=' + plan.originalDate, 'DELETE');
            await loadWeek();
        }));
    } else line.append(actionButton('Unschedule', async () => {
        if (!confirm('Remove ' + plan.name + ' from ' + plan.scheduledDate + '?')) return;
        await request('schedule/' + plan.id, 'DELETE');
        if (activePlan === plan.id || editingSession === plan.id) edit();
        await loadWeek();
    }));
    return line;
}

async function loadWeek() {
    const version = ++calendarVersion;
    const start = mondayShown;
    const today = localDay();
    const current = mondayFor(today);
    const week = day => request('schedule?start=' + day);
    const [plans, thisWeek] = await Promise.all([week(start), current === start ? null : week(current)]);
    if (version !== calendarVersion) return;
    const logs = new Map(historyItems.filter(item => item.scheduleId).map(item => [item.scheduleId, item]));
    const todaysPlans = (thisWeek ?? plans).filter(plan => plan.scheduledDate === today);
    $('#today').replaceChildren();
    if (!todaysPlans.length) $('#today').textContent = 'No workouts scheduled today.';
    for (const plan of todaysPlans) $('#today').append(planLine(plan, logs.get(plan.id), today));
    const done = plans.filter(plan => logs.has(plan.id)).length;
    const skipped = plans.filter(plan => plan.skipped).length;
    $('#weekCount').textContent = start + ' – ' + shiftDay(start, 6) + ' · ' + done + ' of ' +
        (plans.length - skipped) + ' completed' + (skipped ? ' · ' + skipped + ' skipped' : '');
    $('#calendar').replaceChildren();
    for (let i = 0; i < 7; i++) {
        const day = shiftDay(start, i);
        const label = document.createElement('strong');
        label.textContent = new Date(day + 'T12:00:00').toLocaleDateString(undefined, {weekday:'long'}) + ' ' + day;
        const section = document.createElement('section');
        section.append(label);
        const entries = plans.filter(plan => plan.scheduledDate === day);
        if (!entries.length) section.append(' · Free');
        for (const plan of entries) section.append(planLine(plan, logs.get(plan.id), today));
        $('#calendar').append(section);
    }
}

function navigateWeek(start) {
    mondayShown = start;
    $('#plannedDate').value = start === mondayFor(localDay()) ? localDay() : start;
    run(loadWeek);
}

$('#previousWeek').onclick = () => navigateWeek(shiftDay(mondayShown, -7));
$('#nextWeek').onclick = () => navigateWeek(shiftDay(mondayShown, 7));
$('#currentWeek').onclick = () => navigateWeek(mondayFor(localDay()));
$('#repeatWeekly').onchange = () => {
    $('#weekdays').hidden = !$('#repeatWeekly').checked;
};
$('#schedule').onsubmit = event => {
    event.preventDefault();
    const date = $('#plannedDate').value;
    const entry = {routineId: Number($('#plannedRoutine').value), date};
    const repeat = $('#repeatWeekly').checked;
    let first = date;
    if (repeat) {
        const options = Array.from($('#weekdays').querySelectorAll('input'));
        entry.days = options.filter(box => box.checked).map(box => box.value);
        if (!entry.days.length) {
            $('#message').textContent = 'Select at least one weekday.';
            options[0].focus();
            return;
        }
        const weekday = (new Date(date + 'T12:00:00').getDay() + 6) % 7;
        const offset = options.findIndex((_, i) => options[(weekday + i) % 7].checked);
        first = shiftDay(date, offset);
    }
    run(async () => {
        $('#scheduleButton').disabled = true;
        try {
            await request(repeat ? 'schedule/weekly' : 'schedule', 'POST', entry);
            mondayShown = mondayFor(first);
            await loadWeek();
            $('#message').textContent = repeat ? 'Weekly schedule saved. First session: ' + first : 'Session scheduled.';
        } finally {
            $('#scheduleButton').disabled = !savedRoutines.length;
        }
    });
};
