const STORAGE_KEY = "shs-research-scorer";

const DEFAULT_RUBRIC = [
  { id: "ch1", name: "Chapter 1 — Background of the Study", max: 10 },
  { id: "ch2", name: "Chapter 2 — Review of Related Literature", max: 15 },
  { id: "ch3", name: "Chapter 3 — Methodology", max: 15 },
  { id: "data", name: "Data Gathering & Analysis", max: 15 },
  { id: "report", name: "Written Report & Formatting", max: 15 },
  { id: "presentation", name: "Oral Presentation / Defense", max: 10 },
  { id: "participation", name: "Meetings & Group Participation", max: 10 },
  { id: "leadership", name: "Leadership & Coordination", max: 10 },
];

let state = loadState();
let editingMemberId = null;

function defaultState() {
  return {
    groupName: "",
    researchTitle: "",
    adviserName: "",
    schoolYear: "",
    members: [],
    rubric: structuredClone(DEFAULT_RUBRIC),
    scores: {},
  };
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw);
    return { ...defaultState(), ...parsed };
  } catch {
    return defaultState();
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function uid() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function getMaxTotal() {
  return state.rubric.reduce((sum, c) => sum + Number(c.max || 0), 0);
}

function getMemberScore(memberId, criterionId) {
  return state.scores[memberId]?.[criterionId] ?? "";
}

function setMemberScore(memberId, criterionId, value) {
  if (!state.scores[memberId]) state.scores[memberId] = {};
  if (value === "" || value === null) {
    delete state.scores[memberId][criterionId];
  } else {
    state.scores[memberId][criterionId] = Number(value);
  }
  saveState();
}

function memberTotal(memberId) {
  return state.rubric.reduce((sum, c) => {
    const score = getMemberScore(memberId, c.id);
    return sum + (score === "" ? 0 : Number(score));
  }, 0);
}

function equivalentGrade(percentage) {
  if (percentage >= 90) return { label: "Outstanding", class: "excellent" };
  if (percentage >= 85) return { label: "Very Satisfactory", class: "very-good" };
  if (percentage >= 80) return { label: "Satisfactory", class: "good" };
  if (percentage >= 75) return { label: "Fairly Satisfactory", class: "fair" };
  return { label: "Needs Improvement", class: "poor" };
}

function renderGroupInfo() {
  document.getElementById("group-name").value = state.groupName;
  document.getElementById("research-title").value = state.researchTitle;
  document.getElementById("adviser-name").value = state.adviserName;
  document.getElementById("school-year").value = state.schoolYear;
}

function renderMembers() {
  const list = document.getElementById("member-list");
  const empty = document.getElementById("members-empty");
  list.innerHTML = "";

  if (state.members.length === 0) {
    empty.classList.remove("hidden");
    return;
  }

  empty.classList.add("hidden");

  state.members.forEach((member) => {
    const li = document.createElement("li");
    li.className = "member-item";
    li.innerHTML = `
      <div class="member-info">
        <strong>${escapeHtml(member.name)}</strong>
        ${member.role ? `<span>${escapeHtml(member.role)}</span>` : ""}
      </div>
      <div class="member-actions">
        <button type="button" class="btn btn-secondary btn-sm" data-edit="${member.id}">Edit</button>
        <button type="button" class="btn-icon" data-delete="${member.id}" title="Remove member">&times;</button>
      </div>
    `;
    list.appendChild(li);
  });

  list.querySelectorAll("[data-edit]").forEach((btn) => {
    btn.addEventListener("click", () => openMemberDialog(btn.dataset.edit));
  });

  list.querySelectorAll("[data-delete]").forEach((btn) => {
    btn.addEventListener("click", () => deleteMember(btn.dataset.delete));
  });
}

function renderRubric() {
  const body = document.getElementById("rubric-body");
  body.innerHTML = "";

  state.rubric.forEach((criterion, index) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>
        <input type="text" value="${escapeAttr(criterion.name)}" data-criterion-name="${criterion.id}">
      </td>
      <td>
        <input type="number" min="1" max="100" value="${criterion.max}" data-criterion-max="${criterion.id}">
      </td>
      <td>
        <button type="button" class="btn-icon" data-remove-criterion="${index}" title="Remove criterion">&times;</button>
      </td>
    `;
    body.appendChild(tr);
  });

  document.getElementById("rubric-total").textContent = getMaxTotal();

  body.querySelectorAll("[data-criterion-name]").forEach((input) => {
    input.addEventListener("input", () => {
      const c = state.rubric.find((r) => r.id === input.dataset.criterionName);
      if (c) c.name = input.value;
      saveState();
      renderScoring();
    });
  });

  body.querySelectorAll("[data-criterion-max]").forEach((input) => {
    input.addEventListener("input", () => {
      const c = state.rubric.find((r) => r.id === input.dataset.criterionMax);
      if (c) c.max = Math.max(1, Number(input.value) || 1);
      saveState();
      renderRubric();
      renderScoring();
      renderResults();
    });
  });

  body.querySelectorAll("[data-remove-criterion]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (state.rubric.length <= 1) {
        alert("You need at least one scoring criterion.");
        return;
      }
      state.rubric.splice(Number(btn.dataset.removeCriterion), 1);
      saveState();
      renderAll();
    });
  });
}

function renderScoring() {
  const table = document.getElementById("scoring-table");
  const empty = document.getElementById("scoring-empty");
  const head = document.getElementById("scoring-head");
  const body = document.getElementById("scoring-body");

  if (state.members.length === 0 || state.rubric.length === 0) {
    table.classList.add("hidden");
    empty.classList.remove("hidden");
    return;
  }

  table.classList.remove("hidden");
  empty.classList.add("hidden");

  head.innerHTML = `
    <tr>
      <th>Member</th>
      ${state.rubric.map((c) => `<th title="Max: ${c.max}">${escapeHtml(shortLabel(c.name))}<br><small>/${c.max}</small></th>`).join("")}
      <th>Total</th>
    </tr>
  `;

  body.innerHTML = "";

  state.members.forEach((member) => {
    const tr = document.createElement("tr");
    const cells = state.rubric.map((c) => {
      const val = getMemberScore(member.id, c.id);
      const invalid = val !== "" && Number(val) > c.max;
      return `
        <td class="score-cell${invalid ? " invalid" : ""}">
          <input type="number" min="0" max="${c.max}" step="0.5"
            value="${val}"
            data-member="${member.id}"
            data-criterion="${c.id}"
            placeholder="0">
        </td>
      `;
    }).join("");

    tr.innerHTML = `
      <td>
        ${escapeHtml(member.name)}
        ${member.role ? `<span class="member-role">${escapeHtml(member.role)}</span>` : ""}
      </td>
      ${cells}
      <td><strong>${memberTotal(member.id)}</strong></td>
    `;
    body.appendChild(tr);
  });

  body.querySelectorAll("input[data-member]").forEach((input) => {
    input.addEventListener("input", () => {
      const memberId = input.dataset.member;
      const criterionId = input.dataset.criterion;
      const criterion = state.rubric.find((c) => c.id === criterionId);
      let value = input.value;

      if (value !== "" && criterion && Number(value) > criterion.max) {
        value = String(criterion.max);
        input.value = value;
      }

      setMemberScore(memberId, criterionId, value);
      renderScoring();
      renderResults();
    });
  });
}

function shortLabel(name) {
  const parts = name.split("—");
  return parts.length > 1 ? parts[1].trim() : name;
}

function renderResults() {
  const body = document.getElementById("results-body");
  const empty = document.getElementById("results-empty");
  const summary = document.getElementById("results-summary");
  const maxTotal = getMaxTotal();

  const ranked = state.members
    .map((m) => ({
      ...m,
      total: memberTotal(m.id),
      percentage: maxTotal > 0 ? (memberTotal(m.id) / maxTotal) * 100 : 0,
    }))
    .sort((a, b) => b.total - a.total);

  const hasScores = ranked.some((m) => m.total > 0);

  if (state.members.length === 0 || !hasScores) {
    body.innerHTML = "";
    summary.innerHTML = "";
    empty.classList.remove("hidden");
    return;
  }

  empty.classList.add("hidden");

  const top = ranked[0];
  const avg = ranked.reduce((s, m) => s + m.percentage, 0) / ranked.length;

  summary.innerHTML = `
    <div class="stat-card gold">
      <div class="stat-label">Top Contributor</div>
      <div class="stat-value">${escapeHtml(top.name)}</div>
    </div>
    <div class="stat-card">
      <div class="stat-label">Highest Score</div>
      <div class="stat-value">${top.total} / ${maxTotal}</div>
    </div>
    <div class="stat-card">
      <div class="stat-label">Group Average</div>
      <div class="stat-value">${avg.toFixed(1)}%</div>
    </div>
    <div class="stat-card">
      <div class="stat-label">Members Scored</div>
      <div class="stat-value">${ranked.filter((m) => m.total > 0).length}</div>
    </div>
  `;

  body.innerHTML = ranked.map((member, index) => {
    const rank = index + 1;
    const grade = equivalentGrade(member.percentage);
    return `
      <tr>
        <td><span class="rank-badge rank-${rank <= 3 ? rank : ""}">${rank}</span></td>
        <td>
          <strong>${escapeHtml(member.name)}</strong>
          ${member.role ? `<br><small>${escapeHtml(member.role)}</small>` : ""}
        </td>
        <td>${member.total} / ${maxTotal}</td>
        <td>${member.percentage.toFixed(1)}%</td>
        <td><span class="grade ${grade.class}">${grade.label}</span></td>
      </tr>
    `;
  }).join("");
}

function openMemberDialog(memberId = null) {
  editingMemberId = memberId;
  const dialog = document.getElementById("member-dialog");
  const title = document.getElementById("member-dialog-title");
  const nameInput = document.getElementById("member-name-input");
  const roleInput = document.getElementById("member-role-input");

  if (memberId) {
    const member = state.members.find((m) => m.id === memberId);
    title.textContent = "Edit Member";
    nameInput.value = member?.name ?? "";
    roleInput.value = member?.role ?? "";
  } else {
    title.textContent = "Add Member";
    nameInput.value = "";
    roleInput.value = "";
  }

  dialog.showModal();
  nameInput.focus();
}

function deleteMember(memberId) {
  const member = state.members.find((m) => m.id === memberId);
  if (!member) return;
  if (!confirm(`Remove ${member.name} from the group? Their scores will also be deleted.`)) return;

  state.members = state.members.filter((m) => m.id !== memberId);
  delete state.scores[memberId];
  saveState();
  renderAll();
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

function escapeAttr(str) {
  return escapeHtml(str).replace(/"/g, "&quot;");
}

function renderAll() {
  renderGroupInfo();
  renderMembers();
  renderRubric();
  renderScoring();
  renderResults();
}

function bindEvents() {
  ["group-name", "research-title", "adviser-name", "school-year"].forEach((id) => {
    document.getElementById(id).addEventListener("input", (e) => {
      const key = {
        "group-name": "groupName",
        "research-title": "researchTitle",
        "adviser-name": "adviserName",
        "school-year": "schoolYear",
      }[id];
      state[key] = e.target.value;
      saveState();
    });
  });

  document.getElementById("add-member-btn").addEventListener("click", () => openMemberDialog());

  function saveMember() {
    const name = document.getElementById("member-name-input").value.trim();
    const role = document.getElementById("member-role-input").value.trim();

    if (!name) {
      document.getElementById("member-name-input").focus();
      return;
    }

    if (editingMemberId) {
      const member = state.members.find((m) => m.id === editingMemberId);
      if (member) {
        member.name = name;
        member.role = role;
      }
    } else {
      state.members.push({ id: uid(), name, role });
    }

    saveState();
    document.getElementById("member-dialog").close();
    renderAll();
  }

  document.getElementById("member-form").addEventListener("submit", (e) => {
    e.preventDefault();
    saveMember();
  });

  document.getElementById("member-save-btn").addEventListener("click", saveMember);

  document.getElementById("member-cancel-btn").addEventListener("click", () => {
    document.getElementById("member-dialog").close();
  });

  document.getElementById("add-criterion-btn").addEventListener("click", () => {
    state.rubric.push({ id: uid(), name: "New Criterion", max: 10 });
    saveState();
    renderAll();
  });

  document.getElementById("reset-rubric-btn").addEventListener("click", () => {
    if (!confirm("Reset rubric to default criteria? Custom criteria will be lost.")) return;
    state.rubric = structuredClone(DEFAULT_RUBRIC);
    saveState();
    renderAll();
  });

  document.getElementById("print-btn").addEventListener("click", () => {
    const title = state.groupName || "Research Group";
    const original = document.title;
    document.title = `${title} — Contribution Report`;
    window.print();
    document.title = original;
  });

  document.getElementById("reset-all-btn").addEventListener("click", () => {
    if (!confirm("Reset ALL data? This cannot be undone.")) return;
    state = defaultState();
    saveState();
    renderAll();
  });
}

bindEvents();
renderAll();
