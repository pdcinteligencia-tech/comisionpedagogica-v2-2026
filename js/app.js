import '../css/style.css';
import { db } from './db.js';
window.db = db;

import { ACADEMIC_AREAS } from './config/constants.js';

document.addEventListener('DOMContentLoaded', () => {
    const authSection = document.getElementById('auth-section');
    const appSection = document.getElementById('app-section');
    const loginForm = document.getElementById('login-form');
    const loginError = document.getElementById('login-error');
    const logoutBtn = document.getElementById('logout-btn');
    const mainContent = document.getElementById('main-content');
    const sidebarLinks = document.querySelectorAll('.sidebar-menu a');

    // -- PWA INSTALLATION LOGIC --
    if ('serviceWorker' in navigator) {
        if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
            // Unregister SW in development to avoid Vite HMR caching issues
            navigator.serviceWorker.getRegistrations().then((registrations) => {
                for (let registration of registrations) {
                    registration.unregister();
                }
            });
        } else {
            window.addEventListener('load', () => {
                navigator.serviceWorker.register('./sw.js').catch(err => console.log('SW setup failed: ', err));
            });
        }
    }

    let deferredPrompt;
    const btnInstallPwa = document.getElementById('btn-install-pwa');

    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        deferredPrompt = e;
        if (btnInstallPwa) btnInstallPwa.style.display = 'flex';
    });

    if (btnInstallPwa) {
        btnInstallPwa.addEventListener('click', async () => {
            if (deferredPrompt) {
                deferredPrompt.prompt();
                const { outcome } = await deferredPrompt.userChoice;
                if (outcome === 'accepted') {
                    btnInstallPwa.style.display = 'none';
                }
                deferredPrompt = null;
            }
        });
    }

    window.addEventListener('appinstalled', () => {
        deferredPrompt = null;
        if (btnInstallPwa) btnInstallPwa.style.display = 'none';
    });

    // Chart Instance
    let dashboardChartInstance = null;

    function updateSidebarVisibility() {
        const settings = window.db.getSettings();

        const isEnabled = (type) => {
            if (!settings.periods) return false;

            const d = new Date();
            const today = new Date(d.getTime() - (d.getTimezoneOffset() * 60000)).toISOString().split('T')[0];

            for (let i = 1; i <= 3; i++) {
                const trim = settings.periods[i];
                if (!trim) continue;
                const start = trim[`${type}_start`];
                const end = trim[`${type}_end`];
                if (start && end && today >= start && today <= end) {
                    return true;
                }
            }
            return false;
        };

        const prelimItem = document.querySelector('a[data-view="preliminary"]');
        const gradesItem = document.querySelector('a[data-view="general-grades"]');

        if (prelimItem) {
            prelimItem.style.display = isEnabled('preliminar') ? '' : 'none';
        }
        if (gradesItem) {
            gradesItem.style.display = isEnabled('calificaciones') ? '' : 'none';
        }
    }

    window.addEventListener('settings-updated', () => {
        updateSidebarVisibility();
    });

    function checkAuth() {
        const user = window.db.getCurrentUser();
        if (user) {
            authSection.classList.add('hidden');
            appSection.classList.remove('hidden');
            document.querySelectorAll('.institution-name-display').forEach(el => el.textContent = window.db.getSettings().unitName || 'Unidad Educativa');
            updateSidebarVisibility();
            loadView('dashboard');
        } else {
            authSection.classList.remove('hidden');
            appSection.classList.add('hidden');
        }
    }

    const togglePasswordBtn = document.getElementById('toggle-password');
    const passwordInput = document.getElementById('login-password');
    const iconEyeClosed = document.getElementById('icon-eye-closed');
    const iconEyeOpen = document.getElementById('icon-eye-open');

    if (togglePasswordBtn && passwordInput) {
        togglePasswordBtn.addEventListener('click', () => {
            const isPassword = passwordInput.getAttribute('type') === 'password';
            passwordInput.setAttribute('type', isPassword ? 'text' : 'password');
            if (isPassword) {
                iconEyeClosed.classList.add('hidden');
                iconEyeOpen.classList.remove('hidden');
            } else {
                iconEyeClosed.classList.remove('hidden');
                iconEyeOpen.classList.add('hidden');
            }
        });
    }

    loginForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const password = loginForm.password.value;
        const user = window.db.login(password);
        if (user) {
            loginError.classList.add('hidden');
            checkAuth();
        } else {
            loginError.textContent = 'Contraseña incorrecta';
            loginError.classList.remove('hidden');
        }
    });

    const handleLogout = () => {
        window.db.logout();
        loginForm.reset();
        checkAuth();
    };

    if (logoutBtn) logoutBtn.addEventListener('click', handleLogout);
    const mobileLogoutBtn = document.getElementById('logout-btn-mobile');
    if (mobileLogoutBtn) mobileLogoutBtn.addEventListener('click', (e) => { e.preventDefault(); handleLogout(); });

    // Lógica para Menú y Responsividad
    const sidebarToggleBtn = document.getElementById('sidebar-toggle-btn');
    const sidebar = document.querySelector('.sidebar');
    const sidebarOverlay = document.getElementById('sidebar-overlay');

    if (sidebarToggleBtn) {
        sidebarToggleBtn.addEventListener('click', () => {
            if (window.innerWidth <= 768) {
                sidebar.classList.toggle('active');
                sidebarOverlay.classList.toggle('active');
            } else {
                sidebar.classList.toggle('collapsed');
            }
        });
    }

    if (sidebarOverlay) {
        sidebarOverlay.addEventListener('click', () => {
            sidebar.classList.remove('active');
            sidebarOverlay.classList.remove('active');
        });
    }

    sidebarLinks.forEach(link => {
        if (link.id === 'logout-btn-mobile' || link.classList.contains('menu-dropdown-toggle')) return;
        link.addEventListener('click', (e) => {
            e.preventDefault();
            const view = e.currentTarget.dataset.view;
            if (!view) return;
            document.querySelectorAll('.sidebar-menu a').forEach(el => el.classList.remove('active'));
            e.currentTarget.classList.add('active');

            // Cerrar menú en móviles al seleccionar una vista
            if (window.innerWidth <= 768 && sidebar && sidebarOverlay) {
                sidebar.classList.remove('active');
                sidebarOverlay.classList.remove('active');
            }

            loadView(view);
        });
    });

    document.querySelectorAll('.menu-dropdown-toggle').forEach(toggleBtn => {
        toggleBtn.addEventListener('click', (e) => {
            e.preventDefault();
            const submenuId = toggleBtn.id.replace('toggle-', 'submenu-');
            const submenu = document.getElementById(submenuId);
            const chevron = toggleBtn.querySelector('.chevron');
            if (submenu) {
                submenu.classList.toggle('hidden');
                if (chevron) {
                    chevron.style.transform = submenu.classList.contains('hidden') ? "rotate(0deg)" : "rotate(180deg)";
                }
            }
        });
    });

    const viewsMap = {
        'dashboard': renderDashboard,
        'students': renderStudents,
        'add-student': renderAddStudent,
        'add-course': renderAddCourse,
        'preliminary': renderPreliminary,
        'grades': renderGrades,
        'general-grades': renderGeneralGrades,
        'view-grades': renderViewGrades,
        'performance': renderPerformance,
        'settings': renderSettings,
        'annual-grades': renderAnnualGrades,
        'annual-performance': renderAnnualPerformance,
        'best-averages': renderBestAverages
    };

    function loadView(viewName, params = {}) {
        const titleMap = {
            'dashboard': 'Panel Principal',
            'students': 'Gestión de Estudiantes',
            'add-student': 'Registro Individual',
            'add-course': 'Registro Masivo (Curso)',
            'preliminary': 'Rendimiento Académico (Preliminar)',
            'grades': 'Áreas de bajo rendimiento',
            'general-grades': 'Registro General de Calificaciones',
            'performance': 'Rendimiento Académico Consolidado',
            'settings': 'Configuración',
            'annual-grades': 'Calificaciones Anuales Centralizadas',
            'annual-performance': 'Rendimiento Anual Consolidado',
            'best-averages': 'Mejores Promedios Académicos'
        };

        document.getElementById('view-title').textContent = titleMap[viewName] || 'Ver Calificaciones Trimestrales';
        if (viewsMap[viewName]) {
            viewsMap[viewName](params);
        }
    }

    function getAvailableCourses() {
        const students = window.db.getStudents();
        const courses = new Set(students.map(s => s.course).filter(c => c && c.trim() !== ''));
        return Array.from(courses).sort((a, b) => {
            const courseOrder = { "1ro": 1, "2do": 2, "3ro": 3, "4to": 4, "5to": 5, "6to": 6, "1°": 1, "2°": 2, "3°": 3, "4°": 4, "5°": 5, "6°": 6 };
            const cA = a.split(' ')[0];
            const cB = b.split(' ')[0];
            const orderA = courseOrder[cA] || 99;
            const orderB = courseOrder[cB] || 99;
            if (orderA !== orderB) return orderA - orderB;
            return a.localeCompare(b);
        });
    }

    function sortStudents(arr) {
        const courseOrder = { "1ro": 1, "2do": 2, "3ro": 3, "4to": 4, "5to": 5, "6to": 6, "1°": 1, "2°": 2, "3°": 3, "4°": 4, "5°": 5, "6°": 6 };
        return arr.sort((a, b) => {
            const cA = a.course ? a.course.split(' ')[0] : "";
            const cB = b.course ? b.course.split(' ')[0] : "";
            const orderA = courseOrder[cA] || 99;
            const orderB = courseOrder[cB] || 99;
            if (orderA !== orderB) return orderA - orderB;

            const pA = a.course || "";
            const pB = b.course || "";
            if (pA !== pB) return pA.localeCompare(pB);

            // CHANGED: Use order to sort students within the same course.
            const oA = a.order !== undefined ? a.order : a.id;
            const oB = b.order !== undefined ? b.order : b.id;
            if (oA !== oB) return oA - oB;

            return a.fullName.localeCompare(b.fullName);
        });
    }

    // --- DASHBOARD ---
    function renderDashboard() {
        const students = window.db.getStudents();
        const records = window.db.getRecords();

        let zeroFail = 0, oneFail = 0, twoFail = 0, threePlusFail = 0;
        const failuresByCourse = {};

        students.forEach(s => {
            const studentRecords = records.filter(r => r.studentId === s.id && (r.preliminary || (r.grade && r.grade < 51)));

            // Count unique failing areas across any trimester (or maybe total failures, prompt doesn't specify, we'll use unique areas)
            const uniqueFailedAreas = new Set(studentRecords.map(r => r.area)).size;

            if (uniqueFailedAreas === 0) zeroFail++;
            else if (uniqueFailedAreas === 1) oneFail++;
            else if (uniqueFailedAreas === 2) twoFail++;
            else threePlusFail++;

            const cName = s.course || "Sin Curso";
            if (!failuresByCourse[cName]) failuresByCourse[cName] = { totalStudents: 0, totalFailures: 0 };
            failuresByCourse[cName].totalStudents++;
            failuresByCourse[cName].totalFailures += uniqueFailedAreas > 0 ? 1 : 0;
        });

        mainContent.innerHTML = `
            <div class="stats-grid">
                <div class="stat-card" style="background: linear-gradient(145deg, #ffffff, #f8fafc); border-left: 5px solid #1e40af; padding-left: 1.25rem;">
                    <h3 style="color: #64748b; font-weight: 700; text-transform: uppercase; font-size: 0.7rem; letter-spacing: 0.05em; margin-bottom: 0.5rem;">Total Estudiantes</h3>
                    <p class="stat-num" style="color: #1e40af;">${students.length}</p>
                </div>
                <div class="stat-card" style="background: linear-gradient(145deg, #ffffff, #f8fafc); border-left: 5px solid #059669; padding-left: 1.25rem;">
                    <h3 style="color: #64748b; font-weight: 700; text-transform: uppercase; font-size: 0.7rem; letter-spacing: 0.05em; margin-bottom: 0.5rem;">Sin Áreas Reprobadas</h3>
                    <p class="stat-num" style="color: #059669;">${zeroFail}</p>
                </div>
                <div class="stat-card" style="background: linear-gradient(145deg, #ffffff, #f8fafc); border-left: 5px solid #d97706; padding-left: 1.25rem;">
                    <h3 style="color: #64748b; font-weight: 700; text-transform: uppercase; font-size: 0.7rem; letter-spacing: 0.05em; margin-bottom: 0.5rem;">1 a 2 Áreas Reprobadas</h3>
                    <p class="stat-num" style="color: #d97706;">${oneFail + twoFail}</p>
                </div>
                <div class="stat-card" style="background: linear-gradient(145deg, #ffffff, #f8fafc); border-left: 5px solid #dc2626; padding-left: 1.25rem;">
                    <h3 style="color: #64748b; font-weight: 700; text-transform: uppercase; font-size: 0.7rem; letter-spacing: 0.05em; margin-bottom: 0.5rem;">Mas de 3 Áreas Reprobadas</h3>
                    <p class="stat-num" style="color: #dc2626;">${threePlusFail}</p>
                </div>
            </div>

            <div class="card">
                <h3 class="mb-1">Estudiantes con Riesgo Académico por Curso</h3>
                <div style="height: 300px; width: 100%;">
                    <canvas id="dashboardChart"></canvas>
                </div>
            </div>
        `;

        if (dashboardChartInstance) dashboardChartInstance.destroy();

        const ctx = document.getElementById('dashboardChart').getContext('2d');
        const labels = Object.keys(failuresByCourse).sort();
        const dataFails = labels.map(l => failuresByCourse[l].totalFailures);

        dashboardChartInstance = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: labels.length ? labels : ['Sin datos'],
                datasets: [{
                    label: 'Estudiantes c/ áreas reprobadas',
                    data: labels.length ? dataFails : [0],
                    backgroundColor: 'rgba(99, 102, 241, 0.7)',
                    borderColor: 'rgba(99, 102, 241, 1)',
                    borderWidth: 1,
                    borderRadius: 4
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                    y: { beginAtZero: true, ticks: { stepSize: 1 } }
                }
            }
        });
    }

    // --- STUDENTS ---
    function renderStudents() {
        const students = sortStudents(window.db.getStudents());
        const enableStudents = window.db.getSettings().enableStudents !== false;

        let html = `
            <div class="actions-bar">
                <input type="text" id="search-student" class="input flex-1" placeholder="Buscar estudiante por nombre...">
                ${enableStudents ? `
                <button id="btn-add-student" class="btn btn-secondary">
                   Registro Individual
                </button>
                <button id="btn-add-course" class="btn btn-primary ml-1">
                   Registro Masivo
                </button>
                ` : ''}
            </div>
            <div class="card">
                <table class="table" id="students-table">
                    <thead>
                        <tr>
                            <th style="width: 5%">N°</th>
                            <th style="width: 30%">Apellidos y Nombres</th>
                            <th style="width: 20%">Curso y Paralelo</th>
                            <th style="width: 25%">Asesor / Observación</th>
                            <th style="width: 20%; text-align: center;">Acciones</th>
                        </tr>
                    </thead>
                    <tbody>
        `;

        if (students.length === 0) {
            html += `<tr><td colspan="6" class="text-center text-muted">No hay estudiantes registrados.</td></tr>`;
        }

        let currentGroup = '';
        let listNumber = 1;
        students.forEach(s => {
            const groupCode = s.course || 'Sin Curso';
            const groupName = s.course || 'Sin Curso';
            if (currentGroup !== groupCode) {
                currentGroup = groupCode;
                listNumber = 1;
                html += `
                <tr class="bg-gray-100 group-header" data-group="${groupCode}">
                    <td colspan="4" class="font-bold text-primary" style="background-color: #f1f5f9; padding: 0.5rem; vertical-align: middle;">Curso: ${groupName}</td>
                    <td style="background-color: #f1f5f9; padding: 0.5rem; text-align: right;">
                        <button class="btn btn-sm btn-secondary btn-toggle-group" data-group="${groupCode}">Mostrar Lista</button>
                    </td>
                </tr>`;
            }
            let obsText = (s.observations && s.observations.trim() !== '-' && s.observations.trim() !== '') ? s.observations : 'Ninguna';
            let obsStyle = obsText === 'Ninguna' ? 'color: #94a3b8; font-style: italic;' : 'color: #0f172a; font-weight: 500;';
            let advHtml = (s.advisorName && s.advisorName.trim() !== '') ? `<div style="font-size: 0.70rem; color: #64748b; font-weight: 700; text-transform: uppercase;">Asesor: ${s.advisorName}</div>` : '';

            html += `
                <tr data-name="${s.fullName.toLowerCase()}" data-group="${groupCode}" class="student-row" style="display: none;">
                    <td class="text-center text-muted font-bold">${listNumber++}</td>
                    <td class="font-bold" style="padding-left: 1rem;">${s.fullName}</td>
                    <td>${s.course}</td>
                    <td>
                        ${advHtml}
                        <div style="font-size: 0.85rem; line-height: 1.2; padding-top: 2px; ${obsStyle}">${obsText}</div>
                    </td>
                    <td style="text-align: center;">
                        <button class="btn btn-sm btn-profile-student" data-id="${s.id}" style="margin-right: 4px; background-color: #0ea5e9; color: white; padding: 0.5rem; border-radius: 6px; display: inline-flex; align-items: center; justify-content: center;" title="Ver perfil">
                            <svg style="pointer-events: none;" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"></path></svg>
                        </button>
                        <button class="btn btn-sm btn-primary btn-edit-student" data-id="${s.id}" style="margin-right: 4px; padding: 0.5rem; border-radius: 6px; display: inline-flex; align-items: center; justify-content: center;" title="Editar">
                            <svg style="pointer-events: none;" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"></path></svg>
                        </button>
                        <button class="btn btn-sm btn-danger btn-del-student" data-id="${s.id}" style="padding: 0.5rem; border-radius: 6px; display: inline-flex; align-items: center; justify-content: center;" title="Eliminar">
                            <svg style="pointer-events: none;" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
                        </button>
                    </td>
                </tr>
            `;
        });

        html += `</tbody></table></div>`;
        mainContent.innerHTML = html;

        if (enableStudents) {
            document.getElementById('btn-add-student').addEventListener('click', () => loadView('add-student'));
            document.getElementById('btn-add-course').addEventListener('click', () => loadView('add-course'));
        }

        document.querySelectorAll('.btn-profile-student').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const id = e.target.dataset.id;
                const student = window.db.getStudentById(id);
                if (student) {
                    const records = window.db.getRecordsByStudent(id);
                    let tableRows = '';
                    let sumAverages = 0;
                    let countAverages = 0;
                    let failedAreasCount = 0;

                    ACADEMIC_AREAS.forEach(area => {
                        const r1 = records.find(r => r.area === area && r.trimester === 1);
                        const r2 = records.find(r => r.area === area && r.trimester === 2);
                        const r3 = records.find(r => r.area === area && r.trimester === 3);

                        const g1 = (r1 && r1.grade !== undefined && r1.grade !== "") ? parseInt(r1.grade) : '-';
                        const g2 = (r2 && r2.grade !== undefined && r2.grade !== "") ? parseInt(r2.grade) : '-';
                        const g3 = (r3 && r3.grade !== undefined && r3.grade !== "") ? parseInt(r3.grade) : '-';

                        let finalAdv = '-';
                        if (g1 !== '-' && g2 !== '-' && g3 !== '-') {
                            finalAdv = Math.round((g1 + g2 + g3) / 3);
                            sumAverages += finalAdv;
                            countAverages++;
                            if (finalAdv < 51) failedAreasCount++;
                        }

                        const styleG1 = (g1 !== '-' && g1 < 51) ? 'color: #dc2626; font-weight: bold;' : '';
                        const styleG2 = (g2 !== '-' && g2 < 51) ? 'color: #dc2626; font-weight: bold;' : '';
                        const styleG3 = (g3 !== '-' && g3 < 51) ? 'color: #dc2626; font-weight: bold;' : '';
                        const styleAdv = (finalAdv !== '-' && finalAdv < 51) ? 'color: #dc2626; font-weight: bold; background-color: #fef2f2;' : 'font-weight: bold; color: #0284c7; background-color: #f0f9ff;';

                        tableRows += `
                            <tr>
                                <td style="text-align: left; padding: 10px 12px; border-bottom: 1px solid #e2e8f0; font-size: 0.85rem; font-weight: 500;">${area}</td>
                                <td style="text-align: center; padding: 10px 8px; border-bottom: 1px solid #e2e8f0; ${styleG1}">${g1}</td>
                                <td style="text-align: center; padding: 10px 8px; border-bottom: 1px solid #e2e8f0; ${styleG2}">${g2}</td>
                                <td style="text-align: center; padding: 10px 8px; border-bottom: 1px solid #e2e8f0; ${styleG3}">${g3}</td>
                                <td style="text-align: center; padding: 10px 8px; border-bottom: 1px solid #e2e8f0; ${styleAdv}">${finalAdv}</td>
                            </tr>
                        `;
                    });

                    let finalGeneralAvg = countAverages > 0 ? parseFloat((sumAverages / countAverages).toFixed(2)) : 0;

                    const profileHtml = `
                        <div style="text-align: left; font-family: 'Inter', sans-serif;">
                            <div style="display: flex; flex-wrap: wrap; gap: 20px; background-color: #f8fafc; padding: 18px; border-radius: 12px; margin-bottom: 24px; border-left: 5px solid #0ea5e9; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05), 0 2px 4px -1px rgba(0, 0, 0, 0.03);">
                                <div style="flex: 1; min-width: 250px;">
                                    <h4 style="margin: 0 0 8px 0; color: #0f172a; font-size: 1.25rem; font-weight: 700;">${student.fullName}</h4>
                                    <div style="font-size: 0.95rem; color: #475569; line-height: 1.5;">
                                        <div style="margin-bottom: 4px;"><strong>Curso:</strong> <span style="color: #1e293b; font-weight: 500;">${student.course}</span></div>
                                        <div style="margin-bottom: 4px;"><strong>Asesor:</strong> <span style="color: #1e293b; font-weight: 500;">${student.advisorName && student.advisorName !== '' ? student.advisorName : 'No asignado'}</span></div>
                                        <div><strong>Observación:</strong> <span style="color: #64748b; font-style: italic;">${student.observations && student.observations !== '-' ? student.observations : 'Ninguna'}</span></div>
                                    </div>
                                </div>
                                <div style="display: flex; gap: 15px; align-items: stretch;">
                                    <div style="text-align: center; background: white; padding: 15px 20px; border-radius: 10px; box-shadow: 0 2px 4px rgba(0,0,0,0.06); min-width: 110px; display: flex; flex-direction: column; justify-content: center;">
                                        <div style="font-size: 0.70rem; color: #64748b; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 8px;">Prom. General</div>
                                        <div style="font-size: 2.2rem; font-weight: 900; color: #0ea5e9; line-height: 1;">${finalGeneralAvg > 0 ? finalGeneralAvg : '-'}</div>
                                    </div>
                                    <div style="text-align: center; background: white; padding: 15px 20px; border-radius: 10px; box-shadow: 0 2px 4px rgba(0,0,0,0.06); min-width: 110px; display: flex; flex-direction: column; justify-content: center;">
                                        <div style="font-size: 0.70rem; color: #64748b; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 8px;">Reprobadas</div>
                                        <div style="font-size: 2.2rem; font-weight: 900; color: ${failedAreasCount > 0 ? '#ef4444' : '#10b981'}; line-height: 1;">${failedAreasCount}</div>
                                    </div>
                                </div>
                            </div>
                            
                            <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #e2e8f0; padding-bottom: 8px; margin-bottom: 16px;">
                                <h4 style="margin: 0; color: #1e293b; font-size: 1.15rem; font-weight: 700; display: flex; align-items: center; gap: 8px;">
                                    <svg width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" style="color: #0ea5e9;"><path stroke-linecap="round" stroke-linejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"></path></svg>
                                    Historial de Calificaciones
                                </h4>
                                <button id="btn-print-profile" class="btn btn-sm btn-secondary flex items-center justify-center gap-1" style="background-color: #10b981; border:none; padding: 6px 12px; border-radius: 6px; box-shadow: 0 2px 4px rgba(16, 185, 129, 0.3); color: white; font-weight: bold; cursor: pointer;">
                                    <svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"></path></svg>
                                    Imprimir
                                </button>
                            </div>
                            <div style="max-height: 380px; overflow-y: auto; border: 1px solid #e2e8f0; border-radius: 10px; box-shadow: inset 0 2px 4px 0 rgba(0, 0, 0, 0.02);">
                                <table style="width: 100%; border-collapse: collapse; font-size: 0.95rem;">
                                    <thead style="position: sticky; top: 0; background-color: #f8fafc; z-index: 10; box-shadow: 0 2px 4px rgba(0,0,0,0.04);">
                                        <tr>
                                            <th style="text-align: left; padding: 12px 14px; color: #475569; border-bottom: 2px solid #cbd5e1; font-weight: 700;">Área Académica</th>
                                            <th style="text-align: center; padding: 12px 8px; color: #475569; border-bottom: 2px solid #cbd5e1; font-weight: 700;">1er Trim</th>
                                            <th style="text-align: center; padding: 12px 8px; color: #475569; border-bottom: 2px solid #cbd5e1; font-weight: 700;">2do Trim</th>
                                            <th style="text-align: center; padding: 12px 8px; color: #475569; border-bottom: 2px solid #cbd5e1; font-weight: 700;">3er Trim</th>
                                            <th style="text-align: center; padding: 12px 8px; color: #0f172a; font-weight: 800; border-bottom: 2px solid #94a3b8; background-color: #f1f5f9;">Pro. Anual</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        ${tableRows}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    `;

                    Swal.fire({
                        title: '',
                        html: profileHtml,
                        width: '800px',
                        showCloseButton: true,
                        showConfirmButton: false,
                        customClass: {
                            popup: 'rounded-xl shadow-2xl'
                        },
                        didOpen: () => {
                            const btnPrint = document.getElementById('btn-print-profile');
                            if (btnPrint) {
                                btnPrint.addEventListener('click', () => {
                                    let printRows = '';
                                    ACADEMIC_AREAS.forEach(area => {
                                        const r1 = records.find(r => r.area === area && r.trimester === 1);
                                        const r2 = records.find(r => r.area === area && r.trimester === 2);
                                        const r3 = records.find(r => r.area === area && r.trimester === 3);

                                        const g1 = (r1 && r1.grade !== undefined && r1.grade !== "") ? parseInt(r1.grade) : '-';
                                        const g2 = (r2 && r2.grade !== undefined && r2.grade !== "") ? parseInt(r2.grade) : '-';
                                        const g3 = (r3 && r3.grade !== undefined && r3.grade !== "") ? parseInt(r3.grade) : '-';

                                        let finalAdv = '-';
                                        if (g1 !== '-' && g2 !== '-' && g3 !== '-') {
                                            finalAdv = Math.round((g1 + g2 + g3) / 3);
                                        }

                                        printRows += `
                                            <tr>
                                                <td class="td-left">${area}</td>
                                                <td>${g1}</td>
                                                <td>${g2}</td>
                                                <td>${g3}</td>
                                                <td><b>${finalAdv}</b></td>
                                            </tr>
                                        `;
                                    });

                                    const printWindow = window.open('', '_blank');
                                    printWindow.document.write(`
                                        <html>
                                        <head>
                                            <title>Impresión de Calificaciones</title>
                                            <style>
                                                body { font-family: 'Segoe UI', Arial, sans-serif; padding: 40px; color: #000; }
                                                .header { text-align: center; margin-bottom: 25px; }
                                                .header h1 { font-size: 24px; margin-bottom: 5px; letter-spacing: 1px; font-weight: bold; }
                                                .header hr { border: none; border-top: 2px solid #000; width: 60%; margin: 10px auto; }
                                                .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 15px; margin-bottom: 30px; font-size: 13px; }
                                                .info-item { background: #f9f9f9; padding: 10px; border-left: 4px solid #000; line-height: 1.4; }
                                                table { width: 100%; border-collapse: collapse; margin-bottom: 40px; font-size: 14px; }
                                                th, td { border: 1px solid #000; padding: 10px; text-align: center; }
                                                th { background-color: #e5e7eb; font-weight: bold; text-transform: uppercase; font-size: 12px; }
                                                .td-left { text-align: left; font-weight: 500; }
                                                @media print {
                                                    body { padding: 0; }
                                                    .info-item { border-left: 4px solid #000 !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
                                                    th { background-color: #e5e7eb !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
                                                }
                                            </style>
                                        </head>
                                        <body>
                                            <div class="header">
                                                <h1>CENTRALIZADOR DE CALIFICACIONES</h1>
                                                <hr>
                                            </div>
                                            
                                            <div class="info-grid">
                                                <div class="info-item"><strong>Estudiante:</strong><br>${student.fullName}</div>
                                                <div class="info-item"><strong>Unidad Educativa:</strong><br>${window.db.getSettings().unitName || 'Unidad Educativa'}</div>
                                                <div class="info-item"><strong>Curso y Paralelo:</strong><br>${student.course || 'Sin Curso'}</div>
                                                <div class="info-item"><strong>Nivel:</strong><br>Secundario Comunitario Productivo</div>
                                                <div class="info-item"><strong>Asesor:</strong><br>${student.advisorName && student.advisorName !== '' ? student.advisorName : 'No asignado'}</div>
                                                <div class="info-item"><strong>Observación:</strong><br>${student.observations && student.observations !== '-' ? student.observations : 'Ninguna'}</div>
                                            </div>

                                            <table>
                                                <thead>
                                                    <tr>
                                                        <th style="text-align: left;">Área Académica</th>
                                                        <th>1er Trim</th>
                                                        <th>2do Trim</th>
                                                        <th>3er Trim</th>
                                                        <th>Pro. Anual</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    ${printRows}
                                                </tbody>
                                            </table>
                                            
                                            <script>
                                                window.onload = function() { setTimeout(function(){ window.print(); window.close(); }, 500); }
                                            </script>
                                        </body>
                                        </html>
                                    `);
                                    printWindow.document.close();
                                });
                            }
                        }
                    });
                }
            });
        });

        document.querySelectorAll('.btn-edit-student').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const id = e.target.dataset.id;
                const student = window.db.getStudentById(id);
                if (student) {
                    Swal.fire({
                        title: 'Editar Estudiante',
                        html: `
                                            <div style = "text-align: left;" >
                                <div class="form-group" style="margin-bottom: 12px;">
                                    <label class="text-sm font-bold">Nombres y Apellidos</label>
                                    <input id="edit-fullname" class="input" value="${student.fullName}" style="width: 100%;">
                                </div>
                                <div style="display: flex; gap: 15px; margin-bottom: 12px;">
                                    <div class="form-group" style="flex: 1; margin-bottom: 0;">
                                        <label class="text-sm font-bold">Curso</label>
                                        <select id="edit-course-num" class="input" required style="width: 100%;">
                                            <option value="1°" ${student.course && student.course.startsWith('1') ? 'selected' : ''}>1° (Primero)</option>
                                            <option value="2°" ${student.course && student.course.startsWith('2') ? 'selected' : ''}>2° (Segundo)</option>
                                            <option value="3°" ${student.course && student.course.startsWith('3') ? 'selected' : ''}>3° (Tercero)</option>
                                            <option value="4°" ${student.course && student.course.startsWith('4') ? 'selected' : ''}>4° (Cuarto)</option>
                                            <option value="5°" ${student.course && student.course.startsWith('5') ? 'selected' : ''}>5° (Quinto)</option>
                                            <option value="6°" ${student.course && student.course.startsWith('6') ? 'selected' : ''}>6° (Sexto)</option>
                                        </select>
                                    </div>
                                    <div class="form-group" style="flex: 1; margin-bottom: 0;">
                                        <label class="text-sm font-bold">Paralelo</label>
                                        <select id="edit-course-letter" class="input" required style="width: 100%;">
                                            <option value="A" ${student.course && student.course.endsWith('A') ? 'selected' : ''}>A</option>
                                            <option value="B" ${student.course && student.course.endsWith('B') ? 'selected' : ''}>B</option>
                                            <option value="C" ${student.course && student.course.endsWith('C') ? 'selected' : ''}>C</option>
                                            <option value="D" ${student.course && student.course.endsWith('D') ? 'selected' : ''}>D</option>
                                            <option value="E" ${student.course && student.course.endsWith('E') ? 'selected' : ''}>E</option>
                                            <option value="F" ${student.course && student.course.endsWith('F') ? 'selected' : ''}>F</option>
                                            <option value="G" ${student.course && student.course.endsWith('G') ? 'selected' : ''}>G</option>
                                        </select>
                                    </div>
                                </div>
                                <div class="form-group" style="margin-bottom: 12px;">
                                    <label class="text-sm font-bold">Asesor</label>
                                    <input id="edit-advisor" class="input" value="${student.advisorName || ''}" style="width: 100%;">
                                </div>
                                <div class="form-group" style="margin-bottom: 0;">
                                    <label class="text-sm font-bold">Observación</label>
                                    <input id="edit-observations" class="input" value="${student.observations && student.observations !== '-' ? student.observations : ''}" placeholder="Ej. TDAH, TDA, DISLEXIA, Retirado, Nuevo, etc." style="width: 100%;">
                                </div>
                            </div>
                                            `,
                        showCancelButton: true,
                        confirmButtonText: 'Guardar cambios',
                        cancelButtonText: 'Cancelar',
                        preConfirm: () => {
                            const fullName = document.getElementById('edit-fullname').value.trim();
                            if (!fullName) {
                                Swal.showValidationMessage('El nombre es requerido');
                                return false;
                            }
                            return {
                                fullName: fullName,
                                course: document.getElementById('edit-course-num').value + ' ' + document.getElementById('edit-course-letter').value,
                                advisorName: document.getElementById('edit-advisor').value.trim(),
                                observations: document.getElementById('edit-observations').value.trim() || '-'
                            }
                        }
                    }).then((result) => {
                        if (result.isConfirmed) {
                            try {
                                window.db.updateStudent(id, result.value);
                                Swal.fire('Guardado', 'Los datos han sido actualizados con seguridad.', 'success').then(() => renderStudents());
                            } catch (e) {
                                Swal.fire('Acción Denegada', e.message, 'error').then(() => btn.click());
                            }
                        }
                    });
                }
            });
        });

        document.querySelectorAll('.btn-del-student').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const id = e.target.dataset.id;
                Swal.fire({
                    title: '¿Eliminar estudiante?',
                    icon: 'warning',
                    showCancelButton: true,
                    confirmButtonText: 'Sí, eliminar'
                }).then((t) => {
                    if (t.isConfirmed) {
                        window.db.deleteStudent(id);
                        renderStudents();
                    }
                });
            });
        });

        document.getElementById('search-student').addEventListener('input', (e) => {
            const term = e.target.value.toLowerCase();
            const rows = document.querySelectorAll('#students-table tbody tr.student-row');
            const headers = document.querySelectorAll('#students-table tbody tr.group-header');

            if (term === '') {
                rows.forEach(r => r.style.display = 'none');
                headers.forEach(h => {
                    h.style.display = '';
                    const btn = h.querySelector('.btn-toggle-group');
                    if (btn) btn.textContent = 'Mostrar Lista';
                });
                return;
            }

            headers.forEach(h => h.style.display = 'none');

            rows.forEach(row => {
                const isMatch = row.dataset.name.includes(term);
                row.style.display = isMatch ? '' : 'none';
                if (isMatch) {
                    const group = row.dataset.group;
                    const header = document.querySelector(`#students-table tbody tr.group-header[data-group="${group}"]`);
                    if (header) {
                        header.style.display = '';
                        const btn = header.querySelector('.btn-toggle-group');
                        if (btn) btn.textContent = 'Ocultar Lista';
                    }
                }
            });
        });

        document.querySelectorAll('.btn-toggle-group').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const group = e.target.dataset.group;
                const rows = document.querySelectorAll(`#students-table tbody tr.student-row[data-group="${group}"]`);
                const isShowing = e.target.textContent === 'Ocultar Lista';

                rows.forEach(r => {
                    r.style.display = isShowing ? 'none' : '';
                });

                e.target.textContent = isShowing ? 'Mostrar Lista' : 'Ocultar Lista';
            });
        });
    }

    function renderAddStudent() {
        mainContent.innerHTML = `
                                            <div class="card max-w-2xl mx-auto">
                                                <form id="form-single">
                                                    <div class="form-group">
                                                        <label>Apellidos y Nombres</label>
                                                        <input type="text" name="fullName" class="input" required>
                                                    </div>
                                                    <div class="grid grid-2">
                                                        <div class="form-group">
                                                            <label>Curso</label>
                                                            <select name="course_num" class="input" required>
                                                                <option value="1°">1° (Primero)</option>
                                                                <option value="2°">2° (Segundo)</option>
                                                                <option value="3°">3° (Tercero)</option>
                                                                <option value="4°">4° (Cuarto)</option>
                                                                <option value="5°">5° (Quinto)</option>
                                                                <option value="6°">6° (Sexto)</option>
                                                            </select>
                                                        </div>
                                                        <div class="form-group">
                                                            <label>Paralelo</label>
                                                            <select name="course_letter" class="input" required>
                                                                <option value="A">A</option>
                                                                <option value="B">B</option>
                                                                <option value="C">C</option>
                                                                <option value="D">D</option>
                                                                <option value="E">E</option>
                                                                <option value="F">F</option>
                                                                <option value="G">G</option>
                                                            </select>
                                                        </div>
                                                    </div>
                                                    <div class="form-group">
                                                        <label>Observación</label>
                                                        <input type="text" name="observations" class="input">
                                                    </div>
                                                    <div class="flex justify-end mt-1">
                                                        <button type="button" class="btn btn-gray mr-1" onclick="document.querySelector('[data-view=students]').click()">Cancelar</button>
                                                        <button type="submit" class="btn btn-secondary">Registrar Estudiante</button>
                                                    </div>
                                                </form>
            </div>
                                            `;

        document.getElementById('form-single').addEventListener('submit', (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            try {
                window.db.addStudent({
                    fullName: fd.get('fullName').trim(),
                    course: fd.get('course_num') + ' ' + fd.get('course_letter'),
                    observations: fd.get('observations') || '-',
                    isMassive: false
                });
                Swal.fire('Éxito', 'Estudiante registrado de forma segura', 'success').then(() => loadView('students'));
            } catch (e) {
                Swal.fire('Error de Seguridad', e.message, 'error');
            }
        });
    }

    function renderAddCourse() {
        mainContent.innerHTML = `
                                            <div class="card max-w-2xl mx-auto">
                                                <form id="form-mass">
                                                    <div class="grid grid-2">
                                                        <div class="form-group">
                                                            <label>Curso</label>
                                                            <select name="course_num" class="input" required>
                                                                <option value="1°">1° (Primero)</option>
                                                                <option value="2°">2° (Segundo)</option>
                                                                <option value="3°">3° (Tercero)</option>
                                                                <option value="4°">4° (Cuarto)</option>
                                                                <option value="5°">5° (Quinto)</option>
                                                                <option value="6°">6° (Sexto)</option>
                                                            </select>
                                                        </div>
                                                        <div class="form-group">
                                                            <label>Paralelo</label>
                                                            <select name="course_letter" class="input" required>
                                                                <option value="A">A</option>
                                                                <option value="B">B</option>
                                                                <option value="C">C</option>
                                                                <option value="D">D</option>
                                                                <option value="E">E</option>
                                                                <option value="F">F</option>
                                                                <option value="G">G</option>
                                                            </select>
                                                        </div>
                                                    </div>
                                                    <div class="form-group">
                                                        <label>Nombre del Asesor de Curso</label>
                                                        <input type="text" name="advisorName" class="input" required>
                                                    </div>
                                                    <div class="form-group">
                                                        <label>Lista de Estudiantes</label>
                                                        <textarea name="studentsList" class="input" rows="10" placeholder="Un estudiante por línea..." required></textarea>
                                                    </div>
                                                    <div class="flex justify-end mt-1">
                                                        <button type="button" class="btn btn-gray mr-1" onclick="document.querySelector('[data-view=students]').click()">Cancelar</button>
                                                        <button type="submit" class="btn btn-primary">Registrar Lista</button>
                                                    </div>
                                                </form>
            </div>
                                            `;

        document.getElementById('form-mass').addEventListener('submit', (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            const course = fd.get('course_num') + ' ' + fd.get('course_letter');
            const advisorName = fd.get('advisorName').trim();
            const list = fd.get('studentsList').split(/\r?\n/).filter(l => l.trim().length > 0);

            try {
                list.forEach(name => {
                    window.db.addStudent({ fullName: name.trim(), course, advisorName, observations: '-', isMassive: true });
                });
                Swal.fire('Éxito', `Se registraron ${list.length} estudiantes correctamente.`, 'success').then(() => loadView('students'));
            } catch (e) {
                Swal.fire('Error de Seguridad', e.message, 'error');
            }
        });
    }

    // --- PRELIMINARY (X MARKING) ---
    function renderPreliminary() {
        mainContent.innerHTML = `
                                            <div class="card mb-2" >
                                                <div class="grid grid-2 items-end">
                                                    <div class="form-group mb-0">
                                                        <label>Área Académica</label>
                                                        <select id="sel-area" class="input">
                                                            <option value="">Seleccione Área</option>
                                                            ${ACADEMIC_AREAS.map(a => `<option value="${a}">${a}</option>`).join('')}
                                                        </select>
                                                    </div>
                                                    <div class="form-group mb-0">
                                                        <label>Curso y Paralelo</label>
                                                        <select id="sel-course" class="input">
                                                            <option value="">Seleccione Curso y Paralelo</option>
                                                            ${getAvailableCourses().map(c => `<option value="${c}">${c}</option>`).join('')}
                                                        </select>
                                                    </div>
                                                </div>
            </div>
                                            <div id="preliminary-container"></div>
                                        `;

        const loadPreliminaryData = () => {
            const area = document.getElementById('sel-area').value;
            const course = document.getElementById('sel-course').value;

            if (!area || !course) {
                document.getElementById('preliminary-container').innerHTML = '';
                return;
            }

            const allStudents = window.db.getStudents();
            const students = sortStudents(allStudents.filter(s => s.course === course));
            const prelims = window.db.getPreliminaries();

            if (students.length === 0) {
                document.getElementById('preliminary-container').innerHTML = `<div class="card text-center text-muted" > No hay estudiantes en este curso.</div> `;
                return;
            }

            const isPrelimEnabled = (trim) => {
                const settings = window.db.getSettings();
                if (!settings.periods || !settings.periods[trim]) return false;
                const start = settings.periods[trim].preliminar_start;
                const end = settings.periods[trim].preliminar_end;
                if (!start || !end) return false;

                const d = new Date();
                const today = new Date(d.getTime() - (d.getTimezoneOffset() * 60000)).toISOString().split('T')[0];
                return today >= start && today <= end;
            };

            const enabled1 = isPrelimEnabled(1);
            const enabled2 = isPrelimEnabled(2);
            const enabled3 = isPrelimEnabled(3);

            const msg = [];
            if (!enabled1) msg.push('1er Trimestre');
            if (!enabled2) msg.push('2do Trimestre');
            if (!enabled3) msg.push('3er Trimestre');
            const lockMsg = msg.length > 0 ? `<div style = "color: #dc2626; font-size: 0.85rem; margin-top: 8px; display: flex; align-items: center; gap: 5px;" > <svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"></path></svg> Registro bloqueado para: <strong>${msg.join(', ')}</strong> (Fuera de periodo habilitado)</div> ` : '';

            let html = `
                                        <div class="card" >
                    <div style="margin-bottom: 20px;">
                        <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 15px; margin-bottom: 10px;">
                            <div style="display: flex; align-items: center; gap: 10px;">
                                <h3 style="color: #1e293b; margin: 0; padding-bottom: 2px; border-bottom: 2px solid #8b5cf6;">Rendimiento Académico (Preliminar)</h3>
                                <span style="font-size: 1rem; color: #475569; margin-left: 10px;">Curso y Paralelo: <strong>${course}</strong></span>
                            </div>
                            <div style="display: flex; align-items: center; gap: 15px; flex-grow: 1; justify-content: flex-end;">
                                <span style="background-color: #8b5cf6; color: white; padding: 6px 12px; border-radius: 6px; font-weight: bold; font-size: 0.95em; box-shadow: 0 4px 6px rgba(139, 92, 246, 0.3); border: 1px solid #7c3aed;">
                                    ${area}
                                </span>
                                <button id="btn-save-preliminary" class="btn btn-secondary flex items-center justify-center gap-1" style="font-size: 1.05rem; padding: 8px 15px; box-shadow: 0 4px 6px rgba(16, 185, 129, 0.25); min-width: max-content; background-color: ${msg.length === 3 ? '#94a3b8' : '#0284c7'}; border-color: ${msg.length === 3 ? '#94a3b8' : '#0284c7'}; cursor: ${msg.length === 3 ? 'not-allowed' : 'pointer'};" ${msg.length === 3 ? 'disabled' : ''}>
                                    <svg width="20" height="20" fill="none" class="mr-1" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3m-1 4l-3 3m0 0l-3-3m3 3V4"></path></svg>
                                   Guardar 
                                </button>
                            </div>
                        </div>
                        <p class="text-sm text-muted mb-0 mt-1">Permite registrar el rendimiento preliminar de los estudiantes. Marque con "X" a los estudiantes que presentan bajo rendimiento en el trimestre correspondiente y presione <strong>Guardar</strong>.</p>
                        ${lockMsg}
                    </div>
                    <table class="table">
                        <thead>
                            <tr>
                                <th style="width: 5%">N°</th>
                                <th style="width: 35%">Estudiante</th>
                                <th style="width: 20%; text-align: center;">1er Trimestre</th>
                                <th style="width: 20%; text-align: center;">2do Trimestre</th>
                                <th style="width: 20%; text-align: center;">3er Trimestre</th>
                            </tr>
                        </thead>
                        <tbody>
            `;

            students.forEach((s, idx) => {
                const getRec = (trim) => prelims.find(p => p.studentId === s.id && p.area === area && p.trimester === trim);
                const r1 = getRec(1) || {};
                const r2 = getRec(2) || {};
                const r3 = getRec(3) || {};

                html += `
                    <tr>
                        <td>${idx + 1}</td>
                        <td class="font-bold">${s.fullName}</td>
                        <td class="text-center">
                            <input type="checkbox" class="cb-prelim" data-id="${s.id}" data-trim="1" style="transform: scale(1.5)" ${r1.preliminary ? 'checked' : ''} ${!enabled1 ? 'disabled' : ''}>
                        </td>
                        <td class="text-center">
                            <input type="checkbox" class="cb-prelim" data-id="${s.id}" data-trim="2" style="transform: scale(1.5)" ${r2.preliminary ? 'checked' : ''} ${!enabled2 ? 'disabled' : ''}>
                        </td>
                        <td class="text-center">
                            <input type="checkbox" class="cb-prelim" data-id="${s.id}" data-trim="3" style="transform: scale(1.5)" ${r3.preliminary ? 'checked' : ''} ${!enabled3 ? 'disabled' : ''}>
                        </td>
                    </tr>
                `;
            });

            html += `</tbody></table>
            </div> `;

            document.getElementById('preliminary-container').innerHTML = html;

            document.querySelectorAll('.cb-prelim').forEach(cb => {
                cb.addEventListener('change', (e) => {
                    const studentId = parseInt(e.target.dataset.id);
                    const trim = parseInt(e.target.dataset.trim);
                    const isChecked = e.target.checked;

                    window.db.upsertPreliminary({
                        studentId: studentId,
                        area: area,
                        trimester: trim,
                        preliminary: isChecked
                    });
                });
            });

            document.getElementById('btn-save-preliminary').addEventListener('click', () => {
                const checkboxes = document.querySelectorAll('.cb-prelim:not([disabled])');
                checkboxes.forEach(cb => {
                    const studentId = parseInt(cb.dataset.id);
                    const trim = parseInt(cb.dataset.trim);
                    const isChecked = cb.checked;

                    window.db.upsertPreliminary({
                        studentId: studentId,
                        area: area,
                        trimester: trim,
                        preliminary: isChecked
                    });
                });

                Swal.fire({
                    icon: 'success',
                    title: '¡Guardado exitoso!',
                    text: 'El rendimiento preliminar ha sido registrado correctamente.',
                    timer: 2000,
                    showConfirmButton: false
                });

                document.getElementById('preliminary-container').innerHTML = '';
                document.getElementById('sel-course').value = '';
            });
        };

        document.getElementById('sel-area').addEventListener('change', loadPreliminaryData);
        document.getElementById('sel-course').addEventListener('change', loadPreliminaryData);
    }

    // --- GRADES ---
    function renderGrades() {
        mainContent.innerHTML = `
                                        <div class="card mb-2" >
                <div class="grid grid-2 items-end">
                    <div class="form-group mb-0">
                        <label>Curso y Paralelo</label>
                        <select id="grade-course" class="input">
                            <option value="">Seleccione Curso y Paralelo</option>
                            ${getAvailableCourses().map(c => `<option value="${c}">${c}</option>`).join('')}
                        </select>
                    </div>
                    <div class="form-group mb-0">
                        <label>Trimestre</label>
                        <select id="grade-trimester" class="input">
                            <option value="1" selected>1er Trimestre</option>
                            <option value="2">2do Trimestre</option>
                            <option value="3">3er Trimestre</option>
                        </select>
                    </div>
                </div>
                <div class="mt-1">
                    <button class="btn btn-secondary" id="btn-load-grades" style="width: 100%;">Visualizar Gráfica del Curso</button>
                </div>
            </div>
                                        <div id="grades-container"></div>
                                    `;

        document.getElementById('btn-load-grades').addEventListener('click', () => {
            const course = document.getElementById('grade-course').value;
            const trimester = document.getElementById('grade-trimester').value;

            if (!course || !trimester) return Swal.fire('Error', 'Seleccione curso y trimestre', 'error');

            const students = sortStudents(window.db.getStudents().filter(s => s.course === course));
            const records = window.db.getRecords();
            const prelims = window.db.getPreliminaries();

            if (students.length === 0) {
                document.getElementById('grades-container').innerHTML = `<div class="card text-center" > No hay alumnos.</div> `;
                return;
            }

            const AREA_COLORS = {
                "Comunicación y Lenguajes": "#ef4444",
                "Lengua Extranjera": "#3b82f6",
                "Ciencias Sociales": "#22c55e",
                "Educación Física": "#8b0174ff",
                "Educación Musical": "#a855f7",
                "Artes Plásticas": "#f97316",
                "Matemática": "#14b8a6",
                "Tecnología": "#6366f1",
                "Ciencias Nat Bio-Geo": "#10b981",
                "Física": "#06b6d4",
                "Química": "#ec4899",
                "Cosmovisiones, Filo-Soc": "#f43f5e",
                "Valores, Esp y Rel": "#f59e0b"
            };

            let html = `
                <style>
                    .area-block-hover {
                        transition: transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.2s ease;
                        z-index: 1;
                        cursor: crosshair;
                    }
                    .area-block-hover:hover {
                        transform: scale(1.15);
                        box-shadow: 0 6px 12px rgba(0, 0, 0, 0.3) !important;
                        z-index: 10;
                    }
                    .trim-highlight {
                        color: #ffffff;
                        background: linear-gradient(135deg, #ef4444 0%, #b91c1c 100%);
                        padding: 4px 12px;
                        border-radius: 8px;
                        font-size: 1.1em;
                        font-weight: 900;
                        box-shadow: 0 2px 6px rgba(239, 68, 68, 0.4);
                        display: inline-block;
                        margin-left: 10px;
                        text-transform: uppercase;
                        letter-spacing: 0.5px;
                    }
                </style>
                    <div class="card" style="overflow-x: auto;">
                        <h3 class="mb-1 text-secondary" style="display: flex; align-items: center; flex-wrap: wrap; gap: 8px;">
                            <span>Áreas de Bajo Rendimiento Reportadas - ${course}</span>
                            <span class="trim-highlight">${trimester}° Trimestre</span>
                        </h3>
                        <p class="text-sm text-muted mb-1">Las áreas con bajo rendimiento o marcadas preliminarmente en riesgo se visualizan interactivamente mediante bloques proporcionales. Pase el cursor sobre cada área para enfocarla.</p>
                        <table class="table" style="width: 100%; min-width: 100%; table-layout: fixed;">
                            <thead>
                                <tr>
                                    <th style="width: 5%">N°</th>
                                    <th style="width: 20%">Estudiante</th>
                                    <th style="width: 65%">Gráfica de Áreas Reportadas</th>
                                    <th style="width: 10%" class="text-center">Total</th>
                                </tr>
                            </thead>
                            <tbody>
                                `;

            students.forEach((s, idx) => {
                const sRecords = records.filter(r => r.studentId === s.id && r.trimester === parseInt(trimester) && (r.grade !== undefined && r.grade !== "" && r.grade < 51));
                const sPrelims = prelims.filter(p => p.studentId === s.id && p.trimester === parseInt(trimester) && p.preliminary === true);

                let combinedAreas = Array.from(new Set([...sRecords.map(r => r.area), ...sPrelims.map(p => p.area)]));
                combinedAreas.sort((a, b) => ACADEMIC_AREAS.indexOf(a) - ACADEMIC_AREAS.indexOf(b));

                let barsHtml = `<div class="area-badge-container">`;

                if (combinedAreas.length === 0) {
                    barsHtml += `<span class="text-muted text-xs" style="display: flex; align-items: center; padding-left: 8px;">No registrado o Sin áreas reprobadas</span>`;
                } else {
                    combinedAreas.forEach(areaName => {
                        const bg = AREA_COLORS[areaName] || '#64748b';
                        barsHtml += `
                            <div class="area-badge-card no-grade" style="background-color: ${bg};">
                                <div class="area-badge-title" title="${areaName}">${areaName}</div>
                            </div>
                        `;
                    });
                }
                barsHtml += `</div>`;

                html += `
                                <tr>
                                    <td class="text-center" style="vertical-align: middle;">${idx + 1}</td>
                                    <td class="font-bold" style="vertical-align: middle; font-size: 1.05rem;">${s.fullName}</td>
                                    <td style="vertical-align: middle; padding: 6px 12px;">${barsHtml}</td>
                                    <td class="text-center font-bold" style="vertical-align: middle;">
                                        <span class="badge ${combinedAreas.length > 2 ? 'badge-danger' : (combinedAreas.length > 0 ? 'badge-warning' : 'badge-success')}" style="font-size: 1.3rem; padding: 6px 12px; border-radius: 8px;">${combinedAreas.length}</span>
                                    </td>
                                </tr>
                                `;
            });

            html += `</tbody></table></div>`;
            document.getElementById('grades-container').innerHTML = html;


        });
    }

    // --- VER CALIFICACIONES (TRIMESTRAL) ---
    function renderViewGrades() {
        mainContent.innerHTML = `
                                    <div class="card mb-2" >
                <div class="grid grid-2 items-end">
                    <div class="form-group mb-0">
                        <label>Curso y Paralelo</label>
                        <select id="vg-course" class="input">
                            <option value="">Seleccione Curso y Paralelo</option>
                            ${getAvailableCourses().map(c => `<option value="${c}">${c}</option>`).join('')}
                        </select>
                    </div>
                    <div class="form-group mb-0">
                        <label>Trimestre</label>
                        <select id="vg-trimester" class="input">
                            <option value="1" selected>1er Trimestre</option>
                            <option value="2">2do Trimestre</option>
                            <option value="3">3er Trimestre</option>
                        </select>
                    </div>
                </div>
                <div class="mt-1">
                    <button class="btn btn-primary" id="btn-load-vg" style="width: 100%;">Cargar Cuadro de Calificaciones</button>
                </div>
            </div>
                    <div id="vg-container"></div>
                `;

        document.getElementById('btn-load-vg').addEventListener('click', () => {
            const course = document.getElementById('vg-course').value;
            const trimester = document.getElementById('vg-trimester').value;

            if (!course || !trimester) return Swal.fire('Error', 'Seleccione curso y trimestre', 'error');

            const allStudents = window.db.getStudents();
            const students = sortStudents(allStudents.filter(s => s.course === course));
            const records = window.db.getRecords();

            if (students.length === 0) {
                document.getElementById('vg-container').innerHTML = `<div class="card text-center text-muted" > No hay estudiantes registrados.</div> `;
                return;
            }

            let html = `
                <style>
                    .table-vg th.vertical-text {
                        writing-mode: vertical-rl;
                        transform: rotate(180deg);
                        white-space: nowrap;
                        vertical-align: bottom;
                        max-height: 250px;
                        height: 220px;
                        font-size: 0.75rem;
                        padding: 10px 4px !important;
                        text-align: left;
                    }
                    .table-vg td, .table-vg th {
                        border: 1px solid #e2e8f0;
                        padding: 6px 4px;
                    }
                    .table-vg th.header-group {
                        background-color: #f1f5f9;
                        text-align: center;
                        letter-spacing: 1px;
                        font-size: 0.8rem;
                        font-weight: 700;
                    }
                </style>
                    <div class="card" style="overflow-x: auto; padding: 1.5rem;">
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1rem;">
                            <h3 class="text-primary" style="margin: 0;">Cuadro Centralizador de Calificaciones - ${course} | ${trimester}° Trimestre</h3>
                            <div style="display: flex; gap: 10px;">
                                <button class="btn btn-warning btn-sm" id="btn-top-students"><svg width="16" height="16" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z"></path></svg> Estudiantes Sobresalientes</button>
                                <button id="btn-print-vg" class="btn btn-sm btn-secondary flex items-center gap-1">
                                    <svg width="16" height="16" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"></path></svg>
                                    Imprimir
                                </button>
                            </div>
                        </div>
                        <table class="table table-vg" style="width: 100%; min-width: 1000px; border-collapse: collapse;">
                            <thead>
                                <tr>
                                    <th rowspan="2" style="width: 3%; text-align: center;">N°</th>
                                    <th rowspan="2" style="width: 25%; font-size: 0.85rem;">APELLIDOS Y NOMBRES</th>
                                    <th colspan="${ACADEMIC_AREAS.length}" class="header-group">ÁREAS DE SABERES Y CONOCIMIENTOS</th>
                                    <th rowspan="2" class="vertical-text" style="font-weight: bold; background-color: #e0f2fe; text-align: center;">PROMEDIO DEL TRIMESTRE</th>
                                    <th rowspan="2" class="vertical-text" style="font-weight: bold; background-color: #fef2f2; text-align: center;">ÁREAS REPROBADAS</th>
                                </tr>
                                <tr>
                                    ${ACADEMIC_AREAS.map(a => `<th class="vertical-text">${a}</th>`).join('')}
                                </tr>
                            </thead>
                            <tbody>
                                `;

            let studentsWithAverages = [];

            students.forEach((s, idx) => {
                let sHtml = `<tr>
                                    <td class="text-center">${idx + 1}</td>
                                    <td class="font-bold whitespace-nowrap" style="font-size: 0.85rem;">${s.fullName}</td>`;

                let totalSuma = 0;
                let countAreas = 0;
                let areasReprobadas = 0;

                ACADEMIC_AREAS.forEach(area => {
                    const rec = records.find(r => r.studentId === s.id && r.area === area && r.trimester === parseInt(trimester));
                    const grade = (rec && rec.grade !== undefined && rec.grade !== "") ? parseInt(rec.grade) : "";

                    if (grade !== "") {
                        totalSuma += grade;
                        countAreas++;
                        if (grade < 51) areasReprobadas++;
                    }

                    const colorStyle = (grade !== "" && grade < 51) ? "color: red; font-weight: bold;" : "";
                    sHtml += `<td class="text-center" style="${colorStyle}">${grade !== "" ? grade : '-'}</td>`;
                });

                let promGeneralNum = countAreas > 0 ? Math.round(totalSuma / countAreas) : 0;
                let promGeneral = promGeneralNum > 0 ? promGeneralNum : "-";

                studentsWithAverages.push({ name: s.fullName, average: promGeneralNum });

                sHtml += `<td class="text-center font-bold" style="background-color: #f0f9ff; color: #0284c7;">${promGeneral}</td>
                                    <td class="text-center font-bold" style="background-color: #fef2f2; color: ${areasReprobadas > 0 ? '#dc2626' : '#94a3b8'};">${areasReprobadas > 0 ? areasReprobadas : ''}</td>
                                </tr>`;

                html += sHtml;
            });

            html += `</tbody></table></div>`;
            document.getElementById('vg-container').innerHTML = html;

            document.getElementById('btn-top-students').addEventListener('click', () => {
                const top5 = studentsWithAverages
                    .filter(s => s.average > 0)
                    .sort((a, b) => b.average - a.average)
                    .slice(0, 5);

                if (top5.length === 0) {
                    return Swal.fire('Sin Datos', 'No existen calificaciones suficientes para calcular el listado de sobresalientes.', 'info');
                }

                let listHtml = `<div style="display: flex; flex-direction: column; gap: 12px; margin-top: 20px; text-align: left;">`;
                top5.forEach((student, index) => {
                    const colors = [
                        { bg: 'linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%)', border: '#fcd34d', text: '#b45309', icon: '#fbbf24', stroke: '#b45309' },
                        { bg: 'linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%)', border: '#cbd5e1', text: '#475569', icon: '#e2e8f0', stroke: '#475569' },
                        { bg: 'linear-gradient(135deg, #fff7ed 0%, #ffedd5 100%)', border: '#fdba74', text: '#c2410c', icon: '#f97316', stroke: '#9a3412' },
                        { bg: '#ffffff', border: '#e2e8f0', text: '#64748b', icon: '#f8fafc', stroke: '#94a3b8' },
                        { bg: '#ffffff', border: '#e2e8f0', text: '#64748b', icon: '#f8fafc', stroke: '#94a3b8' }
                    ];
                    const c = colors[index] || colors[4];
                    const medalSVG = `
                        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M7 23L12 20L17 23V10H7V23Z" fill="${c.border}" stroke="${c.stroke}" stroke-width="1.5" stroke-linejoin="round"/>
                            <circle cx="12" cy="9" r="8" fill="${c.icon}" stroke="${c.stroke}" stroke-width="1.5"/>
                            <text x="12" y="12.5" text-anchor="middle" font-size="10" font-weight="800" fill="${c.stroke}" stroke="none" font-family="Inter, sans-serif">${index + 1}</text>
                        </svg>`;

                    listHtml += `
                        <div style="display: flex; align-items: center; justify-content: space-between; padding: 12px 16px; background: ${c.bg}; border: 1px solid ${c.border}; border-radius: 12px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05); gap: 10px;">
                            <div style="display: flex; align-items: center; gap: 14px; overflow: hidden;">
                                <div style="flex-shrink: 0; display: flex; align-items: center; justify-content: center; width: 42px; height: 42px; background: white; border-radius: 50%; box-shadow: 0 2px 4px rgba(0,0,0,0.05); border: 1px solid ${c.border};">
                                    ${medalSVG}
                                </div>
                                <div style="display: flex; flex-direction: column; overflow: hidden;">
                                    <span style="font-weight: 800; font-size: 1.05rem; color: #0f172a; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 250px;" title="${student.name}">${student.name}</span>
                                    <span style="font-size: 0.75rem; font-weight: 700; color: ${c.text}; text-transform: uppercase; letter-spacing: 0.5px;">Puesto ${index + 1}</span>
                                </div>
                            </div>
                            <div style="display: flex; align-items: baseline; justify-content: center; gap: 3px; background: white; padding: 6px 14px; border-radius: 20px; font-weight: 900; color: ${c.text}; font-size: 1.25rem; border: 2px solid ${c.border}; box-shadow: 0 2px 4px rgba(0,0,0,0.05); flex-shrink: 0; white-space: nowrap;">
                                ${student.average} <span style="font-size: 0.75rem; font-weight: 800; opacity: 0.8; letter-spacing: 0.5px;">Pts</span>
                            </div>
                        </div>
                    `;
                });
                listHtml += `</div>`;

                Swal.fire({
                    title: `<span style="font-size: 1.6rem; color: #1e293b; font-weight: 700;">Cuadro de Honor</span>`,
                    html: `<p style="color: #64748b; font-size: 1rem; margin-top: -10px;">¡Felicitaciones a los promedios más altos del ${trimester}° Trimestre!</p>${listHtml}`,
                    icon: 'none', // Remove the default big star since we have nice emojis
                    width: '500px',
                    confirmButtonText: 'Cerrar',
                    confirmButtonColor: '#6366f1',
                    customClass: {
                        popup: 'rounded-lg' // Try to inject softer curves
                    }
                });
            });

            document.getElementById('btn-print-vg').addEventListener('click', () => {
                const advisorName = students.length > 0 && students[0].advisorName && students[0].advisorName !== '-' ? students[0].advisorName : 'Sin Asignar';
                const scale = students.length > 18 ? 18 / students.length : 1;
                const printWindow = window.open('', '_blank');
                let printContent = `
                    <html><head>
                    <title>Reporte ${trimester}° Trimestre - ${course}</title>
                    <style>
                        :root {
                            --print-scale: ${scale};
                        }
                        @page { size: letter landscape; margin: 0; }
                        @media print { 
                            body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } 
                            .print-wrapper {
                                zoom: var(--print-scale);
                            }
                        }
                        body { font-family: 'Inter', 'Segoe UI', Arial, sans-serif; font-size: 11px; margin: 0; color: #1e293b; background: white; line-height: 1.15; }
                        h2 { text-align: center; text-transform: uppercase; margin: 0 0 6px 0; font-size: 18px; color: #0f172a; letter-spacing: 0.5px; font-weight: 800; }
                        .header-row { display: flex; justify-content: space-between; align-items: flex-end; margin-bottom: 8px; padding-bottom: 6px; border-bottom: 2px solid #cbd5e1; }
                        .header-col { display: flex; flex-direction: column; gap: 3px; }
                        .info-text { font-size: 12px; font-weight: 700; color: #475569; text-transform: uppercase; letter-spacing: 0.5px; }
                        table { width: 100%; border-collapse: collapse; margin-bottom: 15px; }
                        th, td { border: 1px solid #94a3b8; padding: 4px 2px; text-align: center; line-height: 1.1; }
                        th.header-group { background-color: #f1f5f9; font-weight: 800; padding: 5px; color: #0f172a; font-size: 12px; text-transform: uppercase; }
                        th.vertical-text {
                            writing-mode: vertical-rl;
                            transform: rotate(180deg);
                            white-space: nowrap;
                            height: 130px;
                            max-height: 130px;
                            font-size: 11px;
                            padding: 4px 0 !important;
                            background-color: #f8fafc;
                            color: #334155;
                            font-weight: 800;
                        }
                        td.student-name { text-align: left; font-weight: 800; white-space: nowrap; padding-left: 8px; font-size: 16px; letter-spacing: 0.3px; }
                        .rojo { color: #dc2626 !important; font-weight: 800; }
                    </style>
                    </head><body>
                    <div class="print-wrapper" style="padding: 8mm; box-sizing: border-box;">
                    <h2>Cuadro Centralizador de Calificaciones - ${trimester}° Trimestre</h2>
                    <div class="header-row">
                        <div class="header-col">
                            <span class="info-text">Unidad Educativa: ${window.db.getSettings().unitName || 'No definida'}</span>
                            <span class="info-text">Nivel: Secundario</span>
                            <span class="info-text" style="color: #0f172a; font-weight: 800;">Curso: ${course}</span>
                        </div>
                        <div class="header-col" style="text-align: right;">
                            <span class="info-text">Gestión: ${new Date().getFullYear()}</span>
                            <span class="info-text" style="color: #0f172a; font-weight: 800; border-bottom: 1px solid #0f172a; display: inline-block;">Asesor de Curso: ${advisorName}</span>
                        </div>
                    </div>
                    <table>
                        <thead>
                            <tr>
                                <th rowspan="2" style="width: 2%; font-size: 11px;">N°</th>
                                <th rowspan="2" style="width: 25%; font-size: 11px;">APELLIDOS Y NOMBRES</th>
                                <th colspan="${ACADEMIC_AREAS.length}" class="header-group">ÁREAS DE SABERES Y CONOCIMIENTOS</th>
                                <th rowspan="2" class="vertical-text" style="background-color: #e0f2fe; color: #0369a1;">PROMEDIO DEL TRIMESTRE</th>
                                <th rowspan="2" class="vertical-text" style="background-color: #fef2f2; color: #b91c1c;">ÁREAS REPROBADAS</th>
                            </tr>
                            <tr>
                                ${ACADEMIC_AREAS.map(a => `<th class="vertical-text">${a}</th>`).join('')}
                            </tr>
                        </thead>
                        <tbody>
                `;

                students.forEach((s, idx) => {
                    let rHtml = `<tr><td>${idx + 1}</td><td class="student-name">${s.fullName}</td>`;
                    let totalSuma = 0;
                    let countAreas = 0;
                    let areasReprobadas = 0;

                    ACADEMIC_AREAS.forEach(area => {
                        const rec = records.find(r => r.studentId === s.id && r.area === area && r.trimester === parseInt(trimester));
                        const grade = (rec && rec.grade !== undefined && rec.grade !== "") ? parseInt(rec.grade) : "";

                        if (grade !== "") {
                            totalSuma += grade;
                            countAreas++;
                            if (grade < 51) areasReprobadas++;
                        }
                        const cssClass = (grade !== "" && grade < 51) ? 'class="rojo"' : '';
                        rHtml += `<td ${cssClass}>${grade !== "" ? grade : '-'}</td>`;
                    });

                    let promGeneralNum = countAreas > 0 ? Math.round(totalSuma / countAreas) : 0;
                    let promGeneral = promGeneralNum > 0 ? promGeneralNum : "-";

                    rHtml += `
                        <td style="background-color: #f0f9ff; color: #0369a1; font-weight: bold;">${promGeneral}</td>
                        <td style="background-color: #fef2f2; color: ${areasReprobadas > 0 ? '#b91c1c' : '#94a3b8'}; font-weight: bold;">${areasReprobadas > 0 ? areasReprobadas : ''}</td>
                    </tr>`;
                    printContent += rHtml;
                });

                printContent += `
                        </tbody>
                    </table>
                    <div style="margin-top: 35px; display: flex; justify-content: space-around; width: 100%;">
                        <div style="text-align: center;">

                        </div>
                        <div style="text-align: center;">
                            
                        </div>
                    </div>
                    </div>
                    </body></html>
                    `;

                if (printWindow) {
                    printWindow.document.write(printContent);
                    printWindow.document.close();

                    printWindow.onafterprint = () => { printWindow.close(); };

                    setTimeout(() => {
                        printWindow.focus();
                        printWindow.print();
                        if (printWindow) printWindow.close();
                    }, 500);
                } else {
                    Swal.fire('Error', 'No se pudo abrir la ventana de impresión. Verifique los bloqueadores de ventanas emergentes (Pop-ups).', 'error');
                }
            });
        });
    }

    // --- PERFORMANCE DASHBOARD ---
    function renderPerformance() {
        mainContent.innerHTML = `
                    <div class="card mb-2" >
                <div class="grid grid-2 items-end">
                    <div class="form-group mb-0">
                        <label>Curso y Paralelo</label>
                        <select id="perf-course" class="input">
                            <option value="">Seleccione Curso y Paralelo</option>
                            ${getAvailableCourses().map(c => `<option value="${c}">${c}</option>`).join('')}
                        </select>
                    </div>
                    <div class="form-group mb-0">
                        <label>Trimestre</label>
                        <select id="perf-trimester" class="input">
                            <option value="1">1er Trimestre</option>
                            <option value="2">2do Trimestre</option>
                            <option value="3">3er Trimestre</option>
                        </select>
                    </div>
                </div>
                <div class="mt-1">
                    <button class="btn btn-primary" id="btn-load-perf" style="width: 100%;">Generar Dashboard de Rendimiento</button>
                </div>
            </div>
                    <div id="perf-container"></div>
                `;

        document.getElementById('btn-load-perf').addEventListener('click', () => {
            const course = document.getElementById('perf-course').value;
            const trimester = document.getElementById('perf-trimester').value;

            if (!course || !trimester) return Swal.fire('Error', 'Seleccione curso y trimestre', 'error');

            const students = sortStudents(window.db.getStudents().filter(s => s.course === course));
            const records = window.db.getRecords();

            if (students.length === 0) {
                document.getElementById('perf-container').innerHTML = `<div class="card text-center" > No hay alumnos en el curso.</div> `;
                return;
            }

            const AREA_COLORS = {
                "Comunicación y Lenguajes": "#ef4444",
                "Lengua Extranjera": "#3b82f6",
                "Ciencias Sociales": "#22c55e",
                "Educación Física": "#017732ff",
                "Educación Musical": "#a855f7",
                "Artes Plásticas": "#f97316",
                "Matemática": "#14b8a6",
                "Tecnología": "#6366f1",
                "Ciencias Nat Bio-Geo": "#10b981",
                "Física": "#06b6d4",
                "Química": "#ec4899",
                "Cosmovisiones, Filo-Soc": "#f43f5e",
                "Valores, Esp y Rel": "#f59e0b"
            };

            let html = `
                <style>
                    .area-block-hover {
                        transition: transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.2s ease;
                        z-index: 1;
                        cursor: crosshair;
                    }
                    .area-block-hover:hover {
                        transform: scale(1.15);
                        box-shadow: 0 6px 12px rgba(0, 0, 0, 0.3) !important;
                        z-index: 10;
                    }
                    .trim-highlight {
                        color: #ffffff;
                        background: linear-gradient(135deg, #ef4444 0%, #b91c1c 100%);
                        padding: 4px 12px;
                        border-radius: 8px;
                        font-size: 1.1em;
                        font-weight: 900;
                        box-shadow: 0 2px 6px rgba(239, 68, 68, 0.4);
                        display: inline-block;
                        margin-left: 10px;
                        text-transform: uppercase;
                        letter-spacing: 0.5px;
                    }
                </style>
                    <div class="card" style="overflow-x: auto;">
                        <h3 class="mb-1 text-secondary" style="display: flex; align-items: center; flex-wrap: wrap; gap: 8px;">
                            <span>Rendimiento Estudiantil (Notas < 51) - ${course}</span>
                            <span class="trim-highlight">${trimester}° Trimestre</span>
                        </h3>
                        <p class="text-sm text-muted mb-1">Este análisis identifica de manera automática las calificaciones ya consolidadas que indican un bajo rendimiento. Pase el cursor para enfocar la materia.</p>
                        <table class="table" style="width: 100%; min-width: 100%; table-layout: fixed;">
                            <thead>
                                <tr>
                                    <th style="width: 5%">N°</th>
                                    <th style="width: 20%">Estudiante</th>
                                    <th style="width: 65%">Áreas Evaluadas en Bajo Rendimiento</th>
                                    <th style="width: 10%" class="text-center">Total</th>
                                </tr>
                            </thead>
                            <tbody>
                                `;

            students.forEach((s, idx) => {
                const sRecords = records.filter(r => r.studentId === s.id && r.trimester === parseInt(trimester) && (r.grade !== undefined && r.grade !== "" && r.grade < 51));

                sRecords.sort((a, b) => ACADEMIC_AREAS.indexOf(a.area) - ACADEMIC_AREAS.indexOf(b.area));

                let barsHtml = `<div class="area-badge-container">`;

                if (sRecords.length === 0) {
                    barsHtml += `<span class="text-muted text-xs" style="display: flex; align-items: center; padding-left: 8px;">Sin notas reprobadas en este trimestre</span>`;
                } else {
                    sRecords.forEach(rec => {
                        const bg = AREA_COLORS[rec.area] || '#64748b';
                        barsHtml += `
                            <div class="area-badge-card" style="background-color: ${bg};">
                                <div class="area-badge-title" title="${rec.area}">${rec.area}</div>
                                <div class="area-badge-grade">${rec.grade}</div>
                            </div>
                        `;
                    });
                }
                barsHtml += `</div>`;

                html += `
                                <tr>
                                    <td class="text-center" style="vertical-align: middle;">${idx + 1}</td>
                                    <td class="font-bold" style="vertical-align: middle; font-size: 1.05rem;">${s.fullName}</td>
                                    <td style="vertical-align: middle; padding: 6px 12px;">${barsHtml}</td>
                                    <td class="text-center font-bold" style="vertical-align: middle;">
                                        <span class="badge ${sRecords.length > 2 ? 'badge-danger' : (sRecords.length > 0 ? 'badge-warning' : 'badge-success')}" style="font-size: 1.3rem; padding: 6px 12px; border-radius: 8px;">${sRecords.length}</span>
                                    </td>
                                </tr>
                                `;
            });

            html += `</tbody></table></div>`;
            document.getElementById('perf-container').innerHTML = html;
        });
    }

    // --- GENERAL GRADES ---
    function renderGeneralGrades() {
        mainContent.innerHTML = `
                                    <div class="card mb-2" >
                <div class="grid grid-2 items-end">
                    <div class="form-group mb-0">
                        <label>Área Académica</label>
                        <select id="gg-area" class="input">
                            <option value="">Seleccione Área</option>
                            ${ACADEMIC_AREAS.map(a => `<option value="${a}">${a}</option>`).join('')}
                        </select>
                    </div>
                    <div class="form-group mb-0">
                        <label>Curso y Paralelo</label>
                        <select id="gg-course" class="input">
                            <option value="">Seleccione Curso y Paralelo</option>
                            ${getAvailableCourses().map(c => `<option value="${c}">${c}</option>`).join('')}
                        </select>
                    </div>
                </div>
                <div class="mt-1">
                    <button class="btn btn-purple" id="btn-load-gg" style="width: 100%;">Cargar Registro General</button>
                </div>
            </div>
                    <div id="gg-container"></div>
                `;

        document.getElementById('btn-load-gg').addEventListener('click', () => {
            const area = document.getElementById('gg-area').value;
            const course = document.getElementById('gg-course').value;

            if (!area || !course) return Swal.fire('Error', 'Seleccione área y curso', 'error');

            const students = sortStudents(window.db.getStudents().filter(s => s.course === course));
            const records = window.db.getRecords();

            if (students.length === 0) {
                document.getElementById('gg-container').innerHTML = `<div class="card text-center" > No hay alumnos.</div> `;
                return;
            }

            const isCalificacionesEnabled = (trim) => {
                const settings = window.db.getSettings();
                if (!settings.periods || !settings.periods[trim]) return false;
                const start = settings.periods[trim].calificaciones_start;
                const end = settings.periods[trim].calificaciones_end;
                if (!start || !end) return false;

                const d = new Date();
                const today = new Date(d.getTime() - (d.getTimezoneOffset() * 60000)).toISOString().split('T')[0];
                return today >= start && today <= end;
            };

            const enabled1 = isCalificacionesEnabled(1);
            const enabled2 = isCalificacionesEnabled(2);
            const enabled3 = isCalificacionesEnabled(3);

            const msg = [];
            if (!enabled1) msg.push('1er Trimestre');
            if (!enabled2) msg.push('2do Trimestre');
            if (!enabled3) msg.push('3er Trimestre');
            const lockMsg = msg.length > 0 ? `<div style = "color: #dc2626; font-size: 0.85rem; margin-top: 8px; display: flex; align-items: center; gap: 5px;" > <svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"></path></svg> Registro bloqueado para: <strong>${msg.join(', ')}</strong> (Fuera de periodo habilitado)</div> ` : '';

            let html = `
                <div class="card" >
                    <div style="margin-bottom: 20px;">
                        <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 15px; margin-bottom: 10px;">
                            <div style="display: flex; align-items: center; gap: 10px;">
                                <h3 style="color: #1e293b; margin: 0; padding-bottom: 2px; border-bottom: 2px solid #8b5cf6;">Registro General de Calificaciones</h3>
                                <span style="font-size: 1rem; color: #475569; margin-left: 10px;">Curso y Paralelo: <strong>${course}</strong></span>
                            </div>
                            <div style="display: flex; align-items: center; gap: 15px; flex-grow: 1; justify-content: flex-end;">
                                <span style="background-color: #8b5cf6; color: white; padding: 6px 12px; border-radius: 6px; font-weight: bold; font-size: 0.95em; box-shadow: 0 4px 6px rgba(139, 92, 246, 0.3); border: 1px solid #7c3aed;">
                                    ${area}
                                </span>
                                <button id="btn-print-gg" class="btn btn-primary flex items-center justify-center gap-1" style="font-size: 1.05rem; padding: 8px 15px; background-color: #0284c7; border-color: #0284c7; min-width: max-content; box-shadow: 0 4px 6px rgba(2, 132, 199, 0.25);">
                                    <svg width="20" height="20" fill="none" class="mr-1" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"></path></svg>
                                    Imprimir
                                </button>
                                <button id="btn-save-gg" class="btn btn-secondary flex items-center justify-center gap-1" style="font-size: 1.05rem; padding: 8px 15px; box-shadow: 0 4px 6px rgba(16, 185, 129, 0.25); min-width: max-content; background-color: ${msg.length === 3 ? '#94a3b8' : '#10b981'}; border-color: ${msg.length === 3 ? '#94a3b8' : '#10b981'}; cursor: ${msg.length === 3 ? 'not-allowed' : 'pointer'};" ${msg.length === 3 ? 'disabled' : ''}>
                                    <svg width="20" height="20" fill="none" class="mr-1" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3m-1 4l-3 3m0 0l-3-3m3 3V4"></path></svg>
                                   Guardar 
                                </button>
                            </div>
                        </div>
                        <p class="text-sm text-muted mb-0 mt-1">Permite registrar notas completas de todos los estudiantes. Puedes <strong>pegar calificaciones directamente desde Excel</strong> seleccionando la primera celda.</p>
                        ${lockMsg}
                    </div>
                    <table class="table">
                        <thead>
                            <tr>
                                <th style="width: 5%">N°</th>
                                <th style="width: 35%">Estudiante</th>
                                <th style="width: 15%; text-align: center;">1er Trim.</th>
                                <th style="width: 15%; text-align: center;">2do Trim.</th>
                                <th style="width: 15%; text-align: center;">3er Trim.</th>
                                <th style="width: 15%; text-align: center;">Prom. Final</th>
                            </tr>
                        </thead>
                        <tbody>
            `;

            students.forEach((s, i) => {
                const sRecords = records.filter(r => r.studentId === s.id && r.area === area);
                const r1 = sRecords.find(r => r.trimester === 1) || {};
                const r2 = sRecords.find(r => r.trimester === 2) || {};
                const r3 = sRecords.find(r => r.trimester === 3) || {};

                const getGradeInput = (trim, rObj, isEnabled) => {
                    const gradeVal = (rObj.grade !== undefined && rObj.grade !== "") ? rObj.grade : "";
                    const warningStyle = gradeVal !== "" && gradeVal < 51 ? "border-color: #dc2626; color: #dc2626; font-weight: bold;" : "";
                    const disabledAttr = !isEnabled ? 'readonly ' : '';
                    const bgStyle = !isEnabled ? 'background-color: #f1f5f9; cursor: not-allowed; ' : '';
                    return `<input type="number" class="input input-grade-gg" data-row-index="${i}" data-sid="${s.id}" data-trim="${trim}" value="${gradeVal}" ${disabledAttr}style="${bgStyle}${warningStyle} text-align: center; padding: 4px; border-radius: 4px; width: 60px;" min="1" max="100">`;
                };

                let initAvg = "-";
                if (r1.grade && r2.grade && r3.grade) {
                    initAvg = Math.round((parseInt(r1.grade) + parseInt(r2.grade) + parseInt(r3.grade)) / 3);
                }
                const avgStyle = initAvg !== "-" && initAvg < 51 ? "color: #dc2626;" : "color: #4F46E5;";

                html += `
                    <tr>
                        <td>${i + 1}</td>
                        <td class="font-bold">${s.fullName}</td>
                        <td class="text-center">${getGradeInput(1, r1, enabled1)}</td>
                        <td class="text-center">${getGradeInput(2, r2, enabled2)}</td>
                        <td class="text-center">${getGradeInput(3, r3, enabled3)}</td>
                        <td class="text-center"><span id="avg-${s.id}" class="avg-label" style="font-size: 1.1rem; font-weight: bold; ${avgStyle}">${initAvg}</span></td>
                    </tr>
                `;
            });

            html += `</tbody></table>
            </div> `;
            document.getElementById('gg-container').innerHTML = html;

            const updateAverageForStudent = (sid) => {
                const stdInputs = document.querySelectorAll(`.input-grade-gg[data-sid="${sid}"]`);
                let total = 0;
                let count = 0;
                stdInputs.forEach(inp => {
                    const val = parseInt(inp.value);
                    if (!isNaN(val) && inp.value !== "") { total += val; count++; }
                });
                const avgSpan = document.getElementById(`avg-${sid}`);
                if (avgSpan) {
                    if (count === 3) {
                        const avg = Math.round(total / 3);
                        avgSpan.textContent = avg;
                        avgSpan.style.color = avg < 51 ? "#dc2626" : "#4F46E5";
                    } else {
                        avgSpan.textContent = "-";
                        avgSpan.style.color = "#4F46E5";
                    }
                }
            };

            const inputs = document.querySelectorAll('.input-grade-gg');

            inputs.forEach(input => {
                input.addEventListener('input', (e) => {
                    const val = parseInt(e.target.value);
                    if (!isNaN(val) && val < 51 && e.target.value !== "") {
                        e.target.style.borderColor = "#dc2626";
                        e.target.style.color = "#dc2626";
                        e.target.style.fontWeight = "bold";
                    } else {
                        e.target.style.borderColor = "";
                        e.target.style.color = "";
                        e.target.style.fontWeight = "";
                    }
                    updateAverageForStudent(e.target.dataset.sid);
                });

                input.addEventListener('paste', (e) => {
                    e.preventDefault();
                    const paste = (e.clipboardData || window.clipboardData).getData('text');
                    const rows = paste.split(/\r?\n/);

                    const startRow = parseInt(e.target.dataset.rowIndex);
                    const startCol = parseInt(e.target.dataset.trim);

                    rows.forEach((rowRaw, rIdx) => {
                        if (!rowRaw.trim()) return;
                        const cols = rowRaw.split('\t');
                        cols.forEach((colVal, cIdx) => {
                            const targetRow = startRow + rIdx;
                            const targetCol = startCol + cIdx;
                            const targetInput = document.querySelector(`.input-grade-gg[data-row-index="${targetRow}"][data-trim="${targetCol}"]`);

                            if (targetInput && !targetInput.readOnly) {
                                let pastedVal = colVal.trim();
                                // Si Excel exporta '0' debido a fórmulas o celdas vacías, lo forzamos a nulo/vacío
                                if (pastedVal === "0") pastedVal = "";

                                targetInput.value = pastedVal;
                                targetInput.dispatchEvent(new Event('input'));
                            }
                        });
                    });
                });
            });

            document.getElementById('btn-save-gg').addEventListener('click', () => {
                const inputs = document.querySelectorAll('.input-grade-gg:not([readonly])');
                inputs.forEach(input => {
                    const sid = parseInt(input.dataset.sid);
                    const trim = parseInt(input.dataset.trim);
                    const val = input.value;

                    // Save the grade if valid, or save as an empty string to clear the grade. Treat "0" as empty.
                    let finalVal = (val === "" || val === "0") ? "" : parseInt(val);

                    window.db.upsertRecord({
                        studentId: sid,
                        area: area,
                        trimester: trim,
                        grade: finalVal
                    });
                });

                Swal.fire('Guardado', 'Las calificaciones han sido guardadas correctamente.', 'success').then(() => {
                    document.getElementById('gg-area').value = "";
                    document.getElementById('gg-container').innerHTML = "";
                });
            });

            document.getElementById('btn-print-gg').addEventListener('click', () => {
                const scale = students.length > 25 ? 25 / students.length : 1;
                let printContent = `
                <style>
                        :root {
                            --print-scale: ${scale};
                        }
                        @page { size: letter portrait; margin: 0; }
                        @media print { 
                            body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } 
                            .print-wrapper {
                                zoom: var(--print-scale);
                            }
                        }
                        body { font-family: 'Inter', 'Segoe UI', Arial, sans-serif; font-size: 12px; margin: 0; color: #1e293b; background: white; line-height: 1.25; }
                        h2 { text-align: center; text-transform: uppercase; margin: 0 0 10px 0; font-size: 20px; color: #0f172a; letter-spacing: 0.5px; font-weight: 800; }
                        .header-row { display: flex; justify-content: space-between; align-items: flex-end; margin-bottom: 12px; padding-bottom: 8px; border-bottom: 2px solid #cbd5e1; }
                        .header-col { display: flex; flex-direction: column; gap: 4px; }
                        .info-text { font-size: 13px; font-weight: 700; color: #475569; text-transform: uppercase; letter-spacing: 0.5px; }
                        table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
                        th, td { border: 1px solid #94a3b8; padding: 6px 4px; text-align: center; }
                        th.header-group { background-color: #e2e8f0; font-weight: 800; padding: 8px; color: #0f172a; font-size: 13px; text-transform: uppercase; }
                        td.student-name { text-align: left; font-weight: 700; white-space: nowrap; padding-left: 8px; font-size: 14px; }
                    </style>
                <div class="print-wrapper" style="padding: 12mm; box-sizing: border-box;">
                    <h2>Boletín General de Calificaciones</h2>
                    <div class="header-row">
                        <div class="header-col">
                            <span class="info-text">Unidad Educativa: ${window.db.getSettings().unitName || 'No definida'}</span>
                            <span class="info-text">Nivel: Secundario</span>
                            <span class="info-text" style="color: #0f172a; font-weight: 800;">Curso: ${course}</span>
                        </div>
                        <div class="header-col" style="text-align: right;">
                            <span class="info-text">Fecha de Impresión: ${new Date().toLocaleDateString('es-ES')}</span>
                            <span class="info-text" style="color: #0f172a; font-weight: 800; border-bottom: 1px solid #0f172a; display: inline-block;">Área: ${area}</span>
                        </div>
                    </div>
                    <table>
                        <thead>
                            <tr>
                                <th style="width: 4%;" class="header-group">N°</th>
                                <th style="width: 46%; text-align: left;" class="header-group">APELLIDOS Y NOMBRES</th>
                                <th style="width: 12.5%;" class="header-group">1er Trim.</th>
                                <th style="width: 12.5%;" class="header-group">2do Trim.</th>
                                <th style="width: 12.5%;" class="header-group">3er Trim.</th>
                                <th style="width: 12.5%; background-color: #e0f2fe; color: #0369a1;" class="header-group">Prom. Final</th>
                            </tr>
                        </thead>
                        <tbody>
                            `;

                students.forEach((s, idx) => {
                    const stdInputs = document.querySelectorAll('.input-grade-gg[data-sid="' + s.id + '"]');
                    const t1 = stdInputs[0] ? stdInputs[0].value : '-';
                    const t2 = stdInputs[1] ? stdInputs[1].value : '-';
                    const t3 = stdInputs[2] ? stdInputs[2].value : '-';
                    const avgSpan = document.getElementById('avg-' + s.id);
                    const avg = avgSpan ? avgSpan.textContent : '-';

                    const avgColor = (avg !== '-' && parseInt(avg) < 51) ? 'color: #dc2626; font-weight: 800;' : 'font-weight: 800; color: #0f172a;';
                    const t1Color = (t1 !== '' && t1 !== '-' && parseInt(t1) < 51) ? 'color: #dc2626; font-weight: 800;' : '';
                    const t2Color = (t2 !== '' && t2 !== '-' && parseInt(t2) < 51) ? 'color: #dc2626; font-weight: 800;' : '';
                    const t3Color = (t3 !== '' && t3 !== '-' && parseInt(t3) < 51) ? 'color: #dc2626; font-weight: 800;' : '';

                    printContent += `
                            <tr>
                                <td style="color: #64748b;">${idx + 1}</td>
                                <td class="student-name" style="color: #0f172a;">${s.fullName}</td>
                                <td style="${t1Color}">${t1 || '-'}</td>
                                <td style="${t2Color}">${t2 || '-'}</td>
                                <td style="${t3Color}">${t3 || '-'}</td>
                                <td style="background-color: #f8fafc; ${avgColor}">${avg}</td>
                            </tr>
                            `;
                });

                printContent += `
                        </tbody>
                    </table>
                    <div style="margin-top: 50px; text-align: center; width: 100%;">
                        
                    </div>
                </div>
            `;

                const printWindow = window.open('', '_blank');
                if (printWindow) {
                    printWindow.document.write('<html><head><title>Boletín de Calificaciones - ' + course + '</title></head><body style="margin:0;">');
                    printWindow.document.write(printContent);
                    printWindow.document.write('</body></html>');
                    printWindow.document.close();

                    printWindow.onafterprint = () => { printWindow.close(); };

                    // Delaying print slightly to ensure render
                    setTimeout(() => {
                        printWindow.focus();
                        printWindow.print();
                        if (printWindow) printWindow.close();
                    }, 500);
                } else {
                    Swal.fire('Error', 'No se pudo abrir la ventana de impresión. Verifique los bloqueadores de ventanas emergentes (Pop-ups).', 'error');
                }
            });
        });
    }

    // --- SETTINGS ---
    function renderSettings() {
        mainContent.innerHTML = `
                <div class="card max-w-2xl mx-auto">
                <h3 class="mb-1">Configuración del Sistema</h3>
                <p class="text-muted text-sm mb-2">Configure los detalles de la Unidad Educativa para la Comisión Pedagógica.</p>
                
                <form id="form-settings">
                    <div class="form-group">
                        <label>Nombre de la Institución</label>
                        <input type="text" name="institutionName" class="input" value="${window.db.getSettings().unitName || 'Unidad Educativa'}">
                    </div>
                    <button type="submit" class="btn btn-primary" style="margin-top: 10px;">Guardar Configuración</button>
                </form>

                <hr style="margin: 20px 0; border: 0; border-top: 1px solid #e2e8f0;">
                <div style="display: flex; justify-content: space-between; align-items: center;">
                    <div>
                        <h4 style="font-weight: 700; margin: 0; color: #1e293b;">Panel de Administrador</h4>
                        <p class="text-sm text-muted" style="margin: 0;">Configuración de periodos de registro para docentes</p>
                    </div>
                    <button id="btn-admin-panel" class="btn btn-outline" style="border-color: #dc2626; color: #dc2626; display: flex; align-items: center; gap: 5px;">
                        <svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"></path></svg>
                        Administrador
                    </button>
                </div>
            </div>
            `;

        document.getElementById('form-settings').addEventListener('submit', (e) => {
            e.preventDefault();
            const name = new FormData(e.target).get('institutionName').trim();
            const newConfig = window.db.updateSettings({ unitName: name });
            document.querySelectorAll('.institution-name-display').forEach(el => el.textContent = newConfig.unitName);
            Swal.fire('Guardado', 'Configuración actualizada para esta institución', 'success');
        });

        document.getElementById('btn-admin-panel').addEventListener('click', () => {
            Swal.fire({
                title: 'Acceso de Administrador',
                input: 'password',
                inputPlaceholder: 'Ingrese la contraseña',
                showCancelButton: true,
                confirmButtonText: 'Ingresar',
                cancelButtonText: 'Cancelar'
            }).then(res => {
                if (res.isConfirmed) {
                    if (res.value === 'admin') {
                        showAdminPanel();
                    } else {
                        Swal.fire('Error', 'Contraseña incorrecta', 'error');
                    }
                }
            });
        });

        // Initialize display across app
        const currentName = window.db.getSettings().unitName;
        if (currentName) {
            document.querySelectorAll('.institution-name-display').forEach(el => el.textContent = currentName);
        }
    }

    function showAdminPanel() {
        const settings = window.db.getSettings();
        const periods = settings.periods || {};

        let html = `<div style = "text-align: left; max-height: 60vh; overflow-y: auto; padding-right: 10px;" > `;
        html += `
            <div style="margin-bottom: 15px; padding: 8px 12px; border-radius: 6px; background-color: #eff6ff; border: 1px solid #bfdbfe; display: flex; align-items: center; justify-content: space-between;">
                <label for="admin-cb-enable-students" style="font-size: 0.85em; font-weight: 700; color: #1e40af; cursor: pointer; margin: 0;">Habilitar registro de estudiantes</label>
                <input type="checkbox" id="admin-cb-enable-students" ${settings.enableStudents !== false ? 'checked' : ''} style="width: 15px; height: 15px; cursor: pointer; margin: 0;">
            </div>
        `;
        [1, 2, 3].forEach(trim => {
            const p = periods[trim] || {};
            html += `
                <div style = "margin-bottom: 20px; padding: 15px; border: 1px solid #e2e8f0; border-radius: 8px; background-color: #f8fafc;" >
                    <h4 style="font-weight: 800; margin-bottom: 15px; color: #0f172a; border-bottom: 2px solid #cbd5e1; padding-bottom: 5px;">${trim}er Trimestre</h4>
                    
                    <div style="margin-bottom: 15px;">
                        <strong style="display: block; font-size: 0.9em; margin-bottom: 8px; color: #475569;">Registro Preliminar</strong>
                        <div style="display: flex; gap: 15px;">
                            <div style="flex: 1;">
                                <label style="font-size: 0.8em; color: #64748b; display: block; margin-bottom: 2px;">Inicio</label>
                                <input type="date" id="p_start_${trim}" class="input" value="${p.preliminar_start || ''}" style="width: 100%; padding: 6px;">
                            </div>
                            <div style="flex: 1;">
                                <label style="font-size: 0.8em; color: #64748b; display: block; margin-bottom: 2px;">Fin</label>
                                <input type="date" id="p_end_${trim}" class="input" value="${p.preliminar_end || ''}" style="width: 100%; padding: 6px;">
                            </div>
                        </div>
                    </div>

                    <div>
                        <strong style="display: block; font-size: 0.9em; margin-bottom: 8px; color: #475569;">Registro de Calificaciones</strong>
                        <div style="display: flex; gap: 15px;">
                            <div style="flex: 1;">
                                <label style="font-size: 0.8em; color: #64748b; display: block; margin-bottom: 2px;">Inicio</label>
                                <input type="date" id="c_start_${trim}" class="input" value="${p.calificaciones_start || ''}" style="width: 100%; padding: 6px;">
                            </div>
                            <div style="flex: 1;">
                                <label style="font-size: 0.8em; color: #64748b; display: block; margin-bottom: 2px;">Fin</label>
                                <input type="date" id="c_end_${trim}" class="input" value="${p.calificaciones_end || ''}" style="width: 100%; padding: 6px;">
                            </div>
                        </div>
                    </div>
                </div>
                `;
        });
        html += `</div> `;

        Swal.fire({
            title: 'Configuración de Periodos',
            html: html,
            width: '600px',
            showCancelButton: true,
            confirmButtonText: 'Guardar Cambios',
            cancelButtonText: 'Cancelar',
            preConfirm: () => {
                const newPeriods = {};
                [1, 2, 3].forEach(trim => {
                    newPeriods[trim] = {
                        preliminar_start: document.getElementById(`p_start_${trim}`).value,
                        preliminar_end: document.getElementById(`p_end_${trim}`).value,
                        calificaciones_start: document.getElementById(`c_start_${trim}`).value,
                        calificaciones_end: document.getElementById(`c_end_${trim}`).value,
                    };
                });
                return {
                    periods: newPeriods,
                    enableStudents: document.getElementById('admin-cb-enable-students').checked
                };
            }
        }).then(res => {
            if (res.isConfirmed) {
                window.db.updateSettings({ periods: res.value.periods, enableStudents: res.value.enableStudents });
                Swal.fire('Guardado', 'La configuración de administrador ha sido actualizada', 'success');
            }
        });
    }

    // --- ANNUAL DASHBOARD ---
    function renderAnnualGrades() {
        mainContent.innerHTML = `
                <div class="card mb-2" >
                <div style="margin-bottom: 10px;">
                    <div class="form-group mb-0">
                        <label>Curso y Paralelo</label>
                        <select id="ag-course" class="input">
                            <option value="">Seleccione Curso y Paralelo</option>
                            ${getAvailableCourses().map(c => `<option value="${c}">${c}</option>`).join('')}
                        </select>
                    </div>
                </div>
                <div class="mt-1">
                    <button class="btn btn-primary" id="btn-load-ag" style="width: 100%;">Centralizar Calificaciones Anuales</button>
                </div>
            </div>
                <div id="ag-container"></div>
            `;

        document.getElementById('btn-load-ag').addEventListener('click', () => {
            const course = document.getElementById('ag-course').value;

            if (!course) return Swal.fire('Error', 'Seleccione curso', 'error');

            const students = sortStudents(window.db.getStudents().filter(s => s.course === course));
            const records = window.db.getRecords();

            if (students.length === 0) {
                document.getElementById('ag-container').innerHTML = `<div class="card text-center" > No hay alumnos.</div> `;
                return;
            }

            let html = `
                <style>
                    .table-annual th.vertical-text {
                        writing-mode: vertical-rl;
                        transform: rotate(180deg);
                        white-space: nowrap;
                        vertical-align: bottom;
                        padding: 10px 5px !important;
                        text-align: left;
                        max-height: 250px;
                        font-size: 0.8rem;
                        background-color: #f8fafc;
                        border: 1px solid #cbd5e1;
                        color: #1e293b;
                    }
                    .table-annual td, .table-annual th {
                        border: 1px solid #cbd5e1;
                        padding: 6px 4px;
                    }
                    .table-annual th.header-group {
                        background-color: #e2e8f0;
                        text-align: center;
                        font-weight: bold;
                        border: 1px solid #cbd5e1;
                        padding: 8px;
                    }
                </style>
                <div class="card" style="overflow-x: auto;">
                    <div class="flex justify-between items-center mb-1">
                        <h3 style="color: #0f172a;">Calificaciones Finales Anuales - ${course}</h3>
                        <div style="display: flex; gap: 10px;">
                            <button class="btn btn-warning btn-sm" id="btn-top-students-ag"><svg width="16" height="16" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z"></path></svg> Estudiantes Sobresalientes</button>
                            <button id="btn-print-ag" class="btn btn-sm btn-secondary flex items-center gap-1">
                                <svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"></path></svg>
                                Imprimir
                            </button>
                        </div>
                    </div>
                    <table class="table table-annual" style="width: 100%; border-collapse: collapse;">
                        <thead>
                            <tr>
                                <th rowspan="2" style="width: 3%; text-align: center; background-color: #f8fafc;">N°</th>
                                <th rowspan="2" style="width: 20%; background-color: #f8fafc; text-align: center; vertical-align: middle;">APELLIDOS Y NOMBRES</th>
                                <th colspan="${ACADEMIC_AREAS.length}" class="header-group">ÁREAS</th>
                                <th rowspan="2" class="vertical-text" style="background-color: #e0f2fe; color: #0369a1; font-weight: bold;">PROMEDIO ANUAL</th>
                                <th rowspan="2" class="vertical-text" style="background-color: #fef2f2; color: #b91c1c; font-weight: bold;">ÁREAS REPROBADAS</th>
                            </tr>
                            <tr>
                                ${ACADEMIC_AREAS.map(a => `<th class="vertical-text">${a}</th>`).join('')}
                            </tr>
                        </thead>
                        <tbody>
                            `;

            let studentsWithAverages = [];

            students.forEach((s, idx) => {
                let sHtml = `<tr>
                                <td class="text-center">${idx + 1}</td>
                                <td class="font-bold whitespace-nowrap">${s.fullName}</td>`;

                let totalSuma = 0;
                let countAreas = 0;
                let areasReprobadas = 0;

                ACADEMIC_AREAS.forEach(area => {
                    const sRecords = records.filter(r => r.studentId === s.id && r.area === area);
                    const r1 = sRecords.find(r => r.trimester === 1) || {};
                    const r2 = sRecords.find(r => r.trimester === 2) || {};
                    const r3 = sRecords.find(r => r.trimester === 3) || {};

                    let promArea = "";
                    if (r1.grade && r2.grade && r3.grade && r1.grade !== "" && r2.grade !== "" && r3.grade !== "") {
                        promArea = Math.round((parseInt(r1.grade) + parseInt(r2.grade) + parseInt(r3.grade)) / 3);
                        totalSuma += promArea;
                        countAreas++;
                        if (promArea < 51) {
                            areasReprobadas++;
                        }
                    }

                    const colorStyle = (promArea !== "" && promArea < 51) ? "color: #dc2626; font-weight: bold;" : "";
                    sHtml += `<td class="text-center" style="${colorStyle}">${promArea}</td>`;
                });

                let promGeneralNum = countAreas > 0 ? parseFloat((totalSuma / countAreas).toFixed(2)) : 0;
                let promGeneral = promGeneralNum > 0 ? promGeneralNum : "-";

                studentsWithAverages.push({ name: s.fullName, average: promGeneralNum });

                sHtml += `<td class="text-center font-bold" style="background-color: #f0f9ff; color: #0284c7;">${promGeneral}</td>
                                <td class="text-center font-bold" style="background-color: #fef2f2; color: ${areasReprobadas > 0 ? '#dc2626' : '#94a3b8'};">${areasReprobadas > 0 ? areasReprobadas : ''}</td>
                            </tr>`;

                html += sHtml;
            });

            html += `</tbody></table></div>`;
            document.getElementById('ag-container').innerHTML = html;

            document.getElementById('btn-top-students-ag').addEventListener('click', () => {
                const top5 = studentsWithAverages
                    .filter(s => s.average > 0)
                    .sort((a, b) => b.average - a.average)
                    .slice(0, 5);

                if (top5.length === 0) {
                    return Swal.fire('Sin Datos', 'No existen calificaciones suficientes para calcular el listado de sobresalientes anual.', 'info');
                }

                let listHtml = `<div style = "display: flex; flex-direction: column; gap: 12px; margin-top: 20px; text-align: left;" > `;
                top5.forEach((student, index) => {
                    const colors = [
                        { bg: 'linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%)', border: '#fcd34d', text: '#b45309', icon: '#fbbf24', stroke: '#b45309' },
                        { bg: 'linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%)', border: '#cbd5e1', text: '#475569', icon: '#e2e8f0', stroke: '#475569' },
                        { bg: 'linear-gradient(135deg, #fff7ed 0%, #ffedd5 100%)', border: '#fdba74', text: '#c2410c', icon: '#f97316', stroke: '#9a3412' },
                        { bg: '#ffffff', border: '#e2e8f0', text: '#64748b', icon: '#f8fafc', stroke: '#94a3b8' },
                        { bg: '#ffffff', border: '#e2e8f0', text: '#64748b', icon: '#f8fafc', stroke: '#94a3b8' }
                    ];
                    const c = colors[index] || colors[4];
                    const medalSVG = `
                        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M7 23L12 20L17 23V10H7V23Z" fill="${c.border}" stroke="${c.stroke}" stroke-width="1.5" stroke-linejoin="round"/>
                            <circle cx="12" cy="9" r="8" fill="${c.icon}" stroke="${c.stroke}" stroke-width="1.5"/>
                            <text x="12" y="12.5" text-anchor="middle" font-size="10" font-weight="800" fill="${c.stroke}" stroke="none" font-family="Inter, sans-serif">${index + 1}</text>
                        </svg>`;

                    listHtml += `
                        <div style="display: flex; align-items: center; justify-content: space-between; padding: 12px 16px; background: ${c.bg}; border: 1px solid ${c.border}; border-radius: 12px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05); gap: 10px;">
                            <div style="display: flex; align-items: center; gap: 14px; overflow: hidden;">
                                <div style="flex-shrink: 0; display: flex; align-items: center; justify-content: center; width: 42px; height: 42px; background: white; border-radius: 50%; box-shadow: 0 2px 4px rgba(0,0,0,0.05); border: 1px solid ${c.border};">
                                    ${medalSVG}
                                </div>
                                <div style="display: flex; flex-direction: column; overflow: hidden;">
                                    <span style="font-weight: 800; font-size: 1.05rem; color: #0f172a; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 250px;" title="${student.name}">${student.name}</span>
                                    <span style="font-size: 0.75rem; font-weight: 700; color: ${c.text}; text-transform: uppercase; letter-spacing: 0.5px;">Puesto ${index + 1}</span>
                                </div>
                            </div>
                            <div style="display: flex; align-items: baseline; justify-content: center; gap: 3px; background: white; padding: 6px 14px; border-radius: 20px; font-weight: 900; color: ${c.text}; font-size: 1.25rem; border: 2px solid ${c.border}; box-shadow: 0 2px 4px rgba(0,0,0,0.05); flex-shrink: 0; white-space: nowrap;">
                                ${student.average} <span style="font-size: 0.75rem; font-weight: 800; opacity: 0.8; letter-spacing: 0.5px;">Pts</span>
                            </div>
                        </div>
                    `;
                });
                listHtml += `</div>`;

                Swal.fire({
                    title: `<span style="font-size: 1.6rem; color: #1e293b; font-weight: 700;">Cuadro de Honor Anual</span>`,
                    html: `<p style="color: #64748b; font-size: 1rem; margin-top: -10px;">¡Felicitaciones a los mejores promedios generales del año!</p>${listHtml}`,
                    icon: 'none',
                    width: '500px',
                    confirmButtonText: 'Cerrar',
                    confirmButtonColor: '#6366f1',
                    customClass: {
                        popup: 'rounded-lg'
                    }
                });
            });

            document.getElementById('btn-print-ag').addEventListener('click', () => {
                const advisorName = students.length > 0 && students[0].advisorName && students[0].advisorName !== '-' ? students[0].advisorName : 'Sin Asignar';
                const printWindow = window.open('', '_blank');
                const scale = students.length > 18 ? 18 / students.length : 1;
                let printContent = `
                <html><head>
                    <title>Reporte Anual - ${course}</title>
                    <style>
                        :root {
                            --print-scale: ${scale};
                        }
                        @page { size: letter landscape; margin: 0; }
                        @media print { 
                            body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } 
                            .print-wrapper {
                                zoom: var(--print-scale);
                            }
                        }
                        body { font-family: 'Inter', 'Segoe UI', Arial, sans-serif; font-size: 11px; margin: 0; color: #1e293b; background: white; line-height: 1.15; }
                        h2 { text-align: center; text-transform: uppercase; margin: 0 0 6px 0; font-size: 18px; color: #0f172a; letter-spacing: 0.5px; font-weight: 800; }
                        .header-row { display: flex; justify-content: space-between; align-items: flex-end; margin-bottom: 8px; padding-bottom: 6px; border-bottom: 2px solid #cbd5e1; }
                        .header-col { display: flex; flex-direction: column; gap: 3px; }
                        .info-text { font-size: 12px; font-weight: 700; color: #475569; text-transform: uppercase; letter-spacing: 0.5px; }
                        table { width: 100%; border-collapse: collapse; margin-bottom: 15px; }
                        th, td { border: 1px solid #94a3b8; padding: 4px 2px; text-align: center; line-height: 1.1; }
                        th.header-group { background-color: #e2e8f0; font-weight: 800; padding: 5px; color: #0f172a; font-size: 12px; text-transform: uppercase; }
                        th.vertical-text {
                            writing-mode: vertical-rl;
                            transform: rotate(180deg);
                            white-space: nowrap;
                            height: 130px;
                            max-height: 130px;
                            font-size: 11px;
                            padding: 4px 0 !important;
                            background-color: #f8fafc;
                            color: #334155;
                            font-weight: 800;
                        }
                        td.student-name { text-align: left; font-weight: 800; white-space: nowrap; padding-left: 8px; font-size: 16px; letter-spacing: 0.3px; }
                        .rojo { color: #dc2626 !important; font-weight: 800; }
                    </style>
                    </head><body>
                    <div class="print-wrapper" style="padding: 8mm; box-sizing: border-box;">
                    <h2>Cuadro Centralizador Final de Calificaciones Anuales</h2>
                    <div class="header-row">
                        <div class="header-col">
                            <span class="info-text">Unidad Educativa: ${window.db.getSettings().unitName || 'No definida'}</span>
                            <span class="info-text">Nivel: Secundario</span>
                            <span class="info-text" style="color: #0f172a; font-weight: 800;">Curso: ${course}</span>
                        </div>
                        <div class="header-col" style="text-align: right;">
                            <span class="info-text">Gestión: ${new Date().getFullYear()}</span>
                            <span class="info-text" style="color: #0f172a; font-weight: 800; border-bottom: 1px solid #0f172a; display: inline-block;">Asesor de Curso: ${advisorName}</span>
                        </div>
                    </div>
                    <table>
                        <thead>
                            <tr>
                                <th rowspan="2" style="width: 2%; font-size: 11px;">N°</th>
                                <th rowspan="2" style="width: 25%; font-size: 11px;">APELLIDOS Y NOMBRES</th>
                                <th colspan="${ACADEMIC_AREAS.length}" class="header-group">ÁREAS DE SABERES Y CONOCIMIENTOS</th>
                                <th rowspan="2" class="vertical-text" style="background-color: #e0f2fe; color: #0369a1;">PROMEDIO ANUAL</th>
                                <th rowspan="2" class="vertical-text" style="background-color: #fef2f2; color: #b91c1c;">ÁREAS REPROBADAS</th>
                            </tr>
                            <tr>
                                ${ACADEMIC_AREAS.map(a => `<th class="vertical-text">${a}</th>`).join('')}
                            </tr>
                        </thead>
                        <tbody>
                `;

                students.forEach((s, idx) => {
                    let rHtml = `<tr><td>${idx + 1}</td><td class="student-name">${s.fullName}</td>`;
                    let totalSuma = 0;
                    let countAreas = 0;
                    let areasReprobadas = 0;

                    ACADEMIC_AREAS.forEach(area => {
                        const sRecords = records.filter(r => r.studentId === s.id && r.area === area);
                        const r1 = sRecords.find(r => r.trimester === 1) || {};
                        const r2 = sRecords.find(r => r.trimester === 2) || {};
                        const r3 = sRecords.find(r => r.trimester === 3) || {};

                        let promArea = "";
                        if (r1.grade && r2.grade && r3.grade && r1.grade !== "" && r2.grade !== "" && r3.grade !== "") {
                            promArea = Math.round((parseInt(r1.grade) + parseInt(r2.grade) + parseInt(r3.grade)) / 3);
                            totalSuma += promArea;
                            countAreas++;
                            if (promArea < 51) areasReprobadas++;
                        }

                        const colorClass = (promArea !== "" && promArea < 51) ? "rojo" : "";
                        rHtml += `<td class="${colorClass}">${promArea}</td>`;
                    });

                    let promGeneral = countAreas > 0 ? (totalSuma / countAreas).toFixed(2) : "-";
                    rHtml += `<td style="font-weight: bold; background-color: #f8fafc;">${promGeneral}</td>
                              <td class="${areasReprobadas > 0 ? 'rojo' : ''}" style="background-color: #f8fafc;">${areasReprobadas > 0 ? areasReprobadas : ''}</td>
                            </tr>`;
                    printContent += rHtml;
                });

                printContent += `</tbody></table>
                    <div style="margin-top: 60px; text-align: center; width: 100%;">

                    </div>
                    </div>
                </body></html>`;

                if (printWindow) {
                    printWindow.document.write(printContent);
                    printWindow.document.close();

                    printWindow.onafterprint = () => { printWindow.close(); };

                    setTimeout(() => {
                        printWindow.focus();
                        printWindow.print();
                        if (printWindow) printWindow.close();
                    }, 500);
                } else {
                    Swal.fire('Error', 'Debe permitir ventanas emergentes.', 'error');
                }
            });
        });
    }

    function renderAnnualPerformance() {
        mainContent.innerHTML = `
                <div class="card mb-2" >
                <div style="margin-bottom: 10px;">
                    <div class="form-group mb-0">
                        <label>Curso y Paralelo</label>
                        <select id="aperf-course" class="input">
                            <option value="">Seleccione Curso y Paralelo</option>
                            ${getAvailableCourses().map(c => `<option value="${c}">${c}</option>`).join('')}
                        </select>
                    </div>
                </div>
                <div class="mt-1">
                    <button class="btn btn-primary" id="btn-load-aperf" style="width: 100%;">Generar Dashboard Consolidado Anual</button>
                </div>
            </div>
                <div id="aperf-container"></div>
            `;

        document.getElementById('btn-load-aperf').addEventListener('click', () => {
            const course = document.getElementById('aperf-course').value;

            if (!course) return Swal.fire('Error', 'Seleccione curso', 'error');

            const students = sortStudents(window.db.getStudents().filter(s => s.course === course));
            const records = window.db.getRecords();

            if (students.length === 0) {
                document.getElementById('aperf-container').innerHTML = `<div class="card text-center" > No hay alumnos en el curso.</div> `;
                return;
            }

            const AREA_COLORS = {
                "Comunicación y Lenguajes": "#ef4444",
                "Lengua Extranjera": "#3b82f6",
                "Ciencias Sociales": "#22c55e",
                "Educación Física": "#eab308",
                "Educación Musical": "#a855f7",
                "Artes Plásticas": "#f97316",
                "Matemática": "#14b8a6",
                "Tecnología": "#6366f1",
                "Ciencias Nat Bio-Geo": "#10b981",
                "Física": "#06b6d4",
                "Química": "#ec4899",
                "Cosmovisiones, Filo-Soc": "#f43f5e",
                "Valores, Esp y Rel": "#f59e0b"
            };

            let html = `
                <style>
                    .area-block-hover {
                        transition: transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.2s ease;
                        z-index: 1;
                        cursor: crosshair;
                    }
                    .area-block-hover:hover {
                        transform: scale(1.15);
                        box-shadow: 0 6px 12px rgba(0, 0, 0, 0.3) !important;
                        z-index: 10;
                    }
                    .trim-highlight {
                        color: #ffffff;
                        background: linear-gradient(135deg, #1e3a8a 0%, #172554 100%);
                        padding: 4px 12px;
                        border-radius: 8px;
                        font-size: 1.1em;
                        font-weight: 900;
                        box-shadow: 0 2px 6px rgba(30, 58, 138, 0.4);
                        display: inline-block;
                        margin-left: 10px;
                        text-transform: uppercase;
                        letter-spacing: 0.5px;
                    }
                </style>
                <div class="card" style="overflow-x: auto;">
                    <h3 class="mb-1 text-secondary" style="display: flex; align-items: center; flex-wrap: wrap; gap: 8px;">
                        <span>Rendimiento Estudiantil (Notas < 51) - ${course}</span>
                        <span class="trim-highlight">FINAL ANUAL</span>
                    </h3>
                    <p class="text-sm text-muted mb-1">Este análisis identifica áreas reprobadas en base a las calificaciones finales anuales.</p>
                    <table class="table" style="width: 100%; min-width: 100%; table-layout: fixed;">
                        <thead>
                            <tr>
                                <th style="width: 5%">N°</th>
                                <th style="width: 20%">Estudiante</th>
                                <th style="width: 65%">Áreas Reprobadas (Anual)</th>
                                <th style="width: 10%" class="text-center">Total</th>
                            </tr>
                        </thead>
                        <tbody>
                            `;

            students.forEach((s, idx) => {
                let failingAreas = [];

                ACADEMIC_AREAS.forEach(area => {
                    const sRecords = records.filter(r => r.studentId === s.id && r.area === area);
                    const r1 = sRecords.find(r => r.trimester === 1) || {};
                    const r2 = sRecords.find(r => r.trimester === 2) || {};
                    const r3 = sRecords.find(r => r.trimester === 3) || {};

                    if (r1.grade && r2.grade && r3.grade && r1.grade !== "" && r2.grade !== "" && r3.grade !== "") {
                        const promArea = Math.round((parseInt(r1.grade) + parseInt(r2.grade) + parseInt(r3.grade)) / 3);
                        if (promArea < 51) {
                            failingAreas.push({ area: area, grade: promArea });
                        }
                    }
                });

                let barsHtml = `<div style="display: flex; gap: 4px; flex-wrap: wrap; min-height: 48px; border-left: 2px solid #cbd5e1; padding-left: 8px;">`;

                if (failingAreas.length === 0) {
                    barsHtml += `<div style="display:flex; align-items:center; color:#94a3b8; font-style:italic;">Ninguna (Sin Riesgo)</div>`;
                } else {
                    failingAreas.forEach(fa => {
                        const bg = AREA_COLORS[fa.area] || '#64748b';
                        barsHtml += `
                            <div class="area-block-hover" style="background-color: ${bg}; color: white; padding: 4px 8px; border-radius: 4px; font-size: 0.8rem; font-weight: 500; display: flex; align-items: center; justify-content: space-between; box-shadow: 0 1px 3px rgba(0,0,0,0.1); width: 220px; height: 32px; flex-shrink: 0;">
                                <span style="margin-right: 6px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; flex-grow: 1; text-align: left;" title="${fa.area}">${fa.area}</span>
                                <span style="background-color: rgba(0,0,0,0.3); padding: 2px 6px; border-radius: 4px; font-weight: bold; min-width: 32px; text-align: center; flex-shrink: 0;">${fa.grade}</span>
                            </div>
                        `;
                    });
                }
                barsHtml += `</div>`;

                html += `
                            <tr>
                                <td class="text-center" style="vertical-align: middle;">${idx + 1}</td>
                                <td class="font-bold" style="vertical-align: middle; font-size: 1.05rem;">${s.fullName}</td>
                                <td style="vertical-align: middle; padding: 6px 12px;">${barsHtml}</td>
                                <td class="text-center font-bold" style="vertical-align: middle;">
                                    <span class="badge ${failingAreas.length > 2 ? 'badge-danger' : (failingAreas.length > 0 ? 'badge-warning' : 'badge-success')}" style="font-size: 1.3rem; padding: 6px 12px; border-radius: 8px;">${failingAreas.length}</span>
                                </td>
                            </tr>
                            `;
            });

            html += `</tbody></table></div>`;
            document.getElementById('aperf-container').innerHTML = html;
        });
    }
    // --- MEJORES PROMEDIOS ---
    function renderBestAverages() {
        mainContent.innerHTML = `
                                <div class="card mb-2" >
                <div style="margin-bottom: 10px;">
                    <div class="form-group mb-0">
                        <label>Curso y Paralelo</label>
                        <select id="ba-course" class="input">
                            <option value="">Toda la Institución</option>
                            ${getAvailableCourses().map(c => `<option value="${c}">${c}</option>`).join('')}
                        </select>
                    </div>
                </div>
                <div class="mt-1">
                    <button class="btn btn-primary" id="btn-load-ba" style="width: 100%;">Generar Rankings de Excelencia</button>
                </div>
            </div>
                <div id="ba-container"></div>
            `;

        document.getElementById('btn-load-ba').addEventListener('click', () => {
            const course = document.getElementById('ba-course').value;

            let students = window.db.getStudents();
            if (course) students = students.filter(s => s.course === course);

            const records = window.db.getRecords();

            if (students.length === 0) {
                document.getElementById('ba-container').innerHTML = `<div class="card text-center text-muted" > No hay estudiantes en los criterios seleccionados.</div> `;
                return;
            }

            let stats = students.map(s => {
                let sumP1 = 0, countP1 = 0;
                let sumP2 = 0, countP2 = 0;
                let sumP3 = 0, countP3 = 0;

                ACADEMIC_AREAS.forEach(area => {
                    const sRecords = records.filter(r => r.studentId === s.id && r.area === area);
                    const r1 = sRecords.find(r => r.trimester === 1) || {};
                    const r2 = sRecords.find(r => r.trimester === 2) || {};
                    const r3 = sRecords.find(r => r.trimester === 3) || {};

                    let g1 = (r1.grade && r1.grade !== "") ? parseInt(r1.grade) : null;
                    let g2 = (r2.grade && r2.grade !== "") ? parseInt(r2.grade) : null;
                    let g3 = (r3.grade && r3.grade !== "") ? parseInt(r3.grade) : null;

                    if (g1 !== null) {
                        sumP1 += g1;
                        countP1++;
                    }
                    if (g1 !== null && g2 !== null) {
                        sumP2 += Math.round((g1 + g2) / 2);
                        countP2++;
                    }
                    if (g1 !== null && g2 !== null && g3 !== null) {
                        sumP3 += Math.round((g1 + g2 + g3) / 3);
                        countP3++;
                    }
                });

                return {
                    name: s.fullName,
                    course: `${s.course} `,
                    p1: countP1 > 0 ? Math.round(sumP1 / countP1) : 0,
                    p2: countP2 > 0 ? Math.round(sumP2 / countP2) : 0,
                    p3: countP3 > 0 ? parseFloat((sumP3 / countP3).toFixed(2)) : 0
                };
            });

            const topP1 = [...stats].filter(s => s.p1 > 0).sort((a, b) => b.p1 - a.p1).slice(0, 5);
            const topP2 = [...stats].filter(s => s.p2 > 0).sort((a, b) => b.p2 - a.p2).slice(0, 5);
            const topP3 = [...stats].filter(s => s.p3 > 0).sort((a, b) => b.p3 - a.p3).slice(0, 5);

            function renderTop5List(list, title, subtitle, scoreKey) {
                if (list.length === 0) {
                    return `<div class="card" style = "flex: 1;" ><h3 class="text-primary" style="font-size: 1.1rem; line-height: 1.2; margin-bottom: 4px;">${title}</h3><p class="text-muted text-sm mb-1">${subtitle}</p><div class="text-center text-muted" style="padding: 30px; background: #f8fafc; border-radius: 8px; margin-top: 15px; font-style: italic;">Sin suficientes datos registrados...</div></div> `;
                }

                let listHtml = `<div style = "display: flex; flex-direction: column; gap: 12px; margin-top: 15px;" > `;
                list.forEach((student, index) => {
                    const bgColors = ['rgba(251, 191, 36, 0.15)', 'rgba(148, 163, 184, 0.15)', 'rgba(180, 83, 9, 0.15)', 'rgba(241, 245, 249, 1)', 'rgba(248, 250, 252, 1)'];
                    const borderColors = ['#fbbf24', '#cbd5e1', '#b45309', '#e2e8f0', '#e2e8f0'];
                    const fontColors = ['#d97706', '#475569', '#92400e', '#334155', '#475569'];
                    const icons = index === 0 ? '🏆' : (index === 1 ? '🥈' : (index === 2 ? '🥉' : '🎖️'));

                    const bg = bgColors[index] || bgColors[4];
                    const border = borderColors[index] || borderColors[4];
                    const fontColor = fontColors[index] || fontColors[4];

                    listHtml += `
                <div style = "display: flex; align-items: center; justify-content: space-between; padding: 12px 14px; background: ${bg}; border-left: 5px solid ${border}; border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.02); transition: transform 0.2s;" >
                              <div style="display: flex; align-items: center; gap: 10px; overflow: hidden;">
                                  <span style="font-size: 1.6rem; line-height: 1; min-width: 30px; text-align: center;">${icons}</span>
                                  <div style="display: flex; flex-direction: column; overflow: hidden;">
                                      <span style="font-weight: 700; font-size: 0.90rem; color: #0f172a; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;" title="${student.name}">${student.name}</span>
                                      <span style="font-size: 0.70rem; font-weight: 700; color: ${fontColor}; text-transform: uppercase;">${student.course}</span>
                                  </div>
                              </div>
                              <div style="display: flex; flex-shrink: 0; align-items: baseline; gap: 2px; background: white; padding: 4px 10px; border-radius: 9999px; font-weight: 800; color: ${fontColor}; font-size: 1.05rem; border: 1px solid rgba(0,0,0,0.05); box-shadow: 0 1px 2px rgba(0,0,0,0.05);">
                                  ${student[scoreKey]} <span style="font-size: 0.65rem; font-weight: 700; opacity: 0.7;">Pts</span>
                              </div>
                          </div>
                `;
                });
                listHtml += `</div> `;
                return `<div class="card" style = "flex: 1; display: flex; flex-direction: column; justify-content: flex-start;" ><h3 class="text-primary mb-0" style="font-size: 1.1rem; line-height: 1.2; margin-bottom: 4px;">${title}</h3><p class="text-muted text-sm mb-1">${subtitle}</p>${listHtml}</div> `;
            }

            document.getElementById('ba-container').innerHTML = `
                <div class="grid grid-3" style = "align-items: stretch; gap: 15px;" >
                    ${renderTop5List(topP1, 'Top 5: 1er Trimestre', 'Promedios obtenidos estrictamente en el 1er trimestre', 'p1')}
                    ${renderTop5List(topP2, 'Top 5: Mitad de Gestión', 'Promedio consolidado del 1er y 2do trimestre', 'p2')}
                    ${renderTop5List(topP3, 'Top 5: Promedio Anual', 'Promedio global final (3 trimestres)', 'p3')}
                </div>
                `;
        });
    }

    // INIT
    db.onReady(() => {
        const currentName = window.db.getSettings().unitName;
        if (currentName) {
            document.querySelectorAll('.institution-name-display').forEach(el => el.textContent = currentName);
        }
        checkAuth();
    });
});
