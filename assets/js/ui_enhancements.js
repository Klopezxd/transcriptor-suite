() => {
        if (!window.__transcriptorUiEnhancements) {
            window.__transcriptorUiEnhancements = true;

            // 1. Toggle abrir/cerrar en los menús desplegables al hacer clic (1er clic abre, 2do clic cierra)
            const toggleCombo = (wrap, e) => {
                const input = wrap.querySelector('input[role="combobox"]');
                if (!input) return;
                const wrapInner = wrap.querySelector('.wrap-inner');
                const isOpen =
                    input.getAttribute('aria-expanded') === 'true' ||
                    (wrapInner && wrapInner.classList.contains('show_options')) ||
                    !!wrap.querySelector('.options');

                e.preventDefault();
                e.stopPropagation();
                if (window.getSelection) {
                    const sel = window.getSelection();
                    if (sel && sel.removeAllRanges) sel.removeAllRanges();
                }

                if (isOpen) {
                    input.blur();
                } else {
                    document.querySelectorAll('input[role="combobox"]').forEach((other) => {
                        if (other !== input) other.blur();
                    });
                    if (document.activeElement === input) {
                        input.blur();
                    }
                    input.focus({ preventScroll: true });
                }
            };

            document.addEventListener('mousedown', (e) => {
                if (e.button !== 0) return;

                const optionTarget = e.target.closest('.options, .option-list, [role="listbox"], [role="option"], li.item');
                if (optionTarget) {
                    setTimeout(() => {
                        document.querySelectorAll('input[role="combobox"]').forEach((inp) => inp.blur());
                        if (window.getSelection) {
                            const sel = window.getSelection();
                            if (sel && sel.removeAllRanges) sel.removeAllRanges();
                        }
                    }, 15);
                    return;
                }

                const wrapInner = e.target.closest('.wrap-inner:has(input[role="combobox"])');
                if (wrapInner && wrapInner.parentElement) {
                    window.__lastComboMousedown = Date.now();
                    toggleCombo(wrapInner.parentElement, e);
                    return;
                }

                document.querySelectorAll('input[role="combobox"]').forEach((inp) => {
                    if (
                        document.activeElement === inp ||
                        inp.getAttribute('aria-expanded') === 'true'
                    ) {
                        inp.blur();
                    }
                });
            }, true);

            document.addEventListener('click', (e) => {
                const optionTarget = e.target.closest('.options, .option-list, [role="listbox"], [role="option"], li.item');
                if (optionTarget) return;

                const wrapInner = e.target.closest('.wrap-inner:has(input[role="combobox"])');
                if (!wrapInner || !wrapInner.parentElement) return;

                if (Date.now() - (window.__lastComboMousedown || 0) < 350) {
                    e.preventDefault();
                    e.stopPropagation();
                    return;
                }
                toggleCombo(wrapInner.parentElement, e);
            }, true);

            // 2. Responsividad en tiempo real al cambiar entre monitores (ej. 24" <-> 16" laptop) sin recargar
            let lastParentVh = 0;
            let lastParentPageInfo = null;
            let modalScrollWatchId = null;

            const isModalVisible = (overlay) => {
                if (!overlay) return false;
                if (overlay.classList.contains('hide') || overlay.classList.contains('hidden')) return false;
                if (overlay.style && overlay.style.display === 'none') return false;
                if (overlay.hasAttribute('hidden')) return false;
                return true;
            };

            const applyModalCenterCoords = (centerY, centerX, visTop = 0, visHeight = 0) => {
                const overlay = document.querySelector('.modal-overlay');
                const dialog = document.querySelector('.modal-dialog');
                if (!overlay || !dialog || !isModalVisible(overlay)) return;

                const effectiveVisHeight = visHeight > 0
                    ? visHeight
                    : (window.visualViewport ? window.visualViewport.height : window.innerHeight);
                const dialogH = dialog.offsetHeight || 0;
                let finalY = centerY;
                if (effectiveVisHeight > 0 && dialogH > 0) {
                    const halfH = dialogH / 2;
                    const minY = visTop + halfH + 12;
                    const maxY = visTop + effectiveVisHeight - halfH - 12;
                    if (maxY >= minY) {
                        finalY = Math.max(minY, Math.min(maxY, finalY));
                    } else {
                        finalY = visTop + effectiveVisHeight / 2;
                    }
                }

                const roundedY = `${Math.round(finalY)}px`;
                const roundedX = `${Math.round(centerX)}px`;
                const roundedVh = effectiveVisHeight > 0 ? `${Math.round(effectiveVisHeight)}px` : '';

                document.documentElement.style.setProperty('--visible-center-y', roundedY);
                document.documentElement.style.setProperty('--visible-center-x', roundedX);
                if (roundedVh) {
                    document.documentElement.style.setProperty('--visible-vh', roundedVh);
                }

                dialog.style.setProperty('--visible-center-y', roundedY);
                dialog.style.setProperty('--visible-center-x', roundedX);
                dialog.style.setProperty('top', roundedY, 'important');
                dialog.style.setProperty('left', roundedX, 'important');
                dialog.style.setProperty('transform', 'translate(-50%, -50%)', 'important');
            };

            const applyModalCenterFromPageInfo = (info) => {
                if (!info || !info.clientHeight) return false;
                const docH = Math.max(
                    document.documentElement ? document.documentElement.scrollHeight : 0,
                    document.body ? document.body.scrollHeight : 0,
                    window.innerHeight || 0
                );
                const docW = Math.max(
                    document.documentElement ? document.documentElement.clientWidth : 0,
                    window.innerWidth || 0
                );
                const iframeTop = (info.offsetTop || 0) - (info.scrollTop || 0);
                const iframeLeft = (info.offsetLeft || 0) - (info.scrollLeft || 0);
                const visTop = Math.max(0, -iframeTop);
                const visBottom = Math.min(docH, info.clientHeight - iframeTop);
                const visLeft = Math.max(0, -iframeLeft);
                const visRight = Math.min(docW, (info.clientWidth || docW) - iframeLeft);

                if (visBottom <= visTop) return false;
                const visHeight = visBottom - visTop;
                const cy = visTop + visHeight / 2;
                const cx = visRight > visLeft ? (visLeft + (visRight - visLeft) / 2) : (docW / 2);
                applyModalCenterCoords(cy, cx, visTop, visHeight);
                return true;
            };

            const stopModalScrollWatcher = () => {
                if (modalScrollWatchId !== null) {
                    clearInterval(modalScrollWatchId);
                    modalScrollWatchId = null;
                }
            };

            const startModalScrollWatcher = () => {
                if (modalScrollWatchId !== null) return;
                if (!(window.parentIFrame && typeof window.parentIFrame.getPageInfo === 'function')) return;
                modalScrollWatchId = setInterval(() => {
                    const overlay = document.querySelector('.modal-overlay');
                    if (!isModalVisible(overlay)) {
                        stopModalScrollWatcher();
                        return;
                    }
                    window.parentIFrame.getPageInfo((info) => {
                        if (!info || !info.clientHeight) return;
                        lastParentPageInfo = info;
                        applyModalCenterFromPageInfo(info);
                    });
                }, 250);
            };

            const centerAdminModal = () => {
                const overlay = document.querySelector('.modal-overlay');
                const dialog = document.querySelector('.modal-dialog');
                if (!overlay || !dialog || !isModalVisible(overlay)) {
                    stopModalScrollWatcher();
                    return;
                }

                const vh = window.visualViewport ? window.visualViewport.height : window.innerHeight;
                const vw = window.visualViewport ? window.visualViewport.width : window.innerWidth;
                const offsetTop = window.visualViewport ? window.visualViewport.offsetTop : 0;
                const offsetLeft = window.visualViewport ? window.visualViewport.offsetLeft : 0;

                if (window.parentIFrame && typeof window.parentIFrame.getPageInfo === 'function') {
                    if (lastParentPageInfo) {
                        applyModalCenterFromPageInfo(lastParentPageInfo);
                    } else {
                        const fallbackH = Math.min(vh || 720, 720);
                        applyModalCenterCoords(offsetTop + fallbackH / 2, offsetLeft + vw / 2, offsetTop, fallbackH);
                    }
                    window.parentIFrame.getPageInfo((info) => {
                        if (!info || !info.clientHeight) return;
                        lastParentPageInfo = info;
                        applyModalCenterFromPageInfo(info);
                    });
                    startModalScrollWatcher();
                    return;
                }

                if (window.self !== window.top && 'IntersectionObserver' in window) {
                    const fallbackH = Math.min(vh || 720, 720);
                    applyModalCenterCoords(offsetTop + fallbackH / 2, offsetLeft + vw / 2, offsetTop, fallbackH);
                    const io = new IntersectionObserver((entries) => {
                        for (const entry of entries) {
                            if (entry.intersectionRect && entry.intersectionRect.height > 0) {
                                const rect = entry.intersectionRect;
                                applyModalCenterCoords(
                                    rect.top + rect.height / 2,
                                    rect.left + rect.width / 2,
                                    rect.top,
                                    rect.height
                                );
                            }
                        }
                        io.disconnect();
                    }, { root: null });
                    io.observe(overlay);
                    return;
                }

                applyModalCenterCoords(offsetTop + vh / 2, offsetLeft + vw / 2, offsetTop, vh);
            };

            window.__centerAdminModal = centerAdminModal;

            const syncViewport = () => {
                const vh = window.visualViewport ? window.visualViewport.height : window.innerHeight;
                const vw = window.visualViewport ? window.visualViewport.width : window.innerWidth;
                const effectiveVh = (window.parentIFrame && lastParentVh > 0) ? lastParentVh : vh;

                if (effectiveVh > 0) {
                    document.documentElement.style.setProperty('--app-vh', `${Math.round(effectiveVh)}px`);
                }
                if (vw > 0) {
                    document.documentElement.style.setProperty('--app-vw', `${Math.round(vw)}px`);
                }

                // Limpiar alturas en línea que Gradio BaseTextbox inyecta al redimensionar
                document.querySelectorAll('.output-textbox textarea').forEach((ta) => {
                    if (ta.style.height) {
                        ta.style.removeProperty('height');
                    }
                });
            };

            const getContentHeight = (customH) => {
                const isStacked = window.innerWidth <= 1024;
                const bodyScroll = document.body ? document.body.scrollHeight : 0;
                const docScroll = document.documentElement ? document.documentElement.scrollHeight : 0;
                const container = document.querySelector('.gradio-container');
                const containerScroll = container ? (container.scrollHeight + (container.offsetTop || 0)) : 0;

                // Medir la posición inferior de elementos clave para garantizar que nada quede recortado
                let maxElementBottom = 0;
                const keyElements = document.querySelectorAll(
                    '.app-footer, .result-card, .result-column, .actions-row, .output-textbox, .main-body-row'
                );
                keyElements.forEach((el) => {
                    if (el && el.getBoundingClientRect) {
                        const rect = el.getBoundingClientRect();
                        const scrollY = window.pageYOffset || document.documentElement.scrollTop || 0;
                        const absBottom = rect.bottom + scrollY;
                        if (absBottom > maxElementBottom) {
                            maxElementBottom = absBottom;
                        }
                    }
                });

                const contentBottom = maxElementBottom > 0 ? Math.ceil(maxElementBottom + 24) : 0;

                // En modo apilado (pantalla dividida, tablet, móvil <= 1024px):
                // Usar la altura real de los elementos de contenido para permitir crecer y encoger tras limpiar.
                if (isStacked) {
                    if (contentBottom > 0) {
                        return Math.max(lastParentVh || 0, contentBottom);
                    }
                    return Math.max(lastParentVh || 0, Math.ceil(Math.max(Number(customH) || 0, containerScroll)));
                }

                const naturalHeight = Math.ceil(Math.max(
                    Number(customH) || 0,
                    bodyScroll,
                    docScroll,
                    containerScroll,
                    contentBottom
                ));

                // En modo desktop (2 columnas): si el alto disponible es suficiente (>= 560px),
                // anclar el iframe a lastParentVh para evitar cualquier barra de scroll vertical en monitor grande.
                if (lastParentVh >= 560) {
                    return lastParentVh;
                }

                return lastParentVh > 0 ? Math.max(lastParentVh, naturalHeight) : naturalHeight;
            };

            const syncIframeSize = () => {
                if (window.parentIFrame && typeof window.parentIFrame.size === 'function') {
                    const finalH = getContentHeight();
                    if (finalH > 0) {
                        window.parentIFrame.size(finalH);
                    }
                }
            };

            const requestParentPageInfo = () => {
                if (window.parentIFrame && typeof window.parentIFrame.getPageInfo === 'function') {
                    window.parentIFrame.getPageInfo((info) => {
                        if (!info || !info.clientHeight) return;
                        lastParentPageInfo = info;
                        const topOffset = Math.max(0, info.offsetTop || 0);
                        const targetH = Math.max(460, info.clientHeight - topOffset);
                        if (Math.abs(targetH - lastParentVh) > 2) {
                            lastParentVh = targetH;
                            document.documentElement.style.setProperty('--app-vh', `${Math.round(targetH)}px`);
                        }
                        syncIframeSize();
                        centerAdminModal();
                    });
                }
            };

            const hookParentIframe = () => {
                if (window.parentIFrame && !window.__transcriptorHookedParentIframe) {
                    window.__transcriptorHookedParentIframe = true;
                    const origSize = window.parentIFrame.size ? window.parentIFrame.size.bind(window.parentIFrame) : null;
                    if (origSize) {
                        window.parentIFrame.size = (customH, customW) => {
                            const targetH = getContentHeight(customH);
                            return origSize(targetH, customW);
                        };
                    }
                    requestParentPageInfo();
                }
            };

            // ── MODO ADMIN SEGURO (ZERO RECURSIÓN) ──
            let currentIsAdmin = null;
            const isElementHidden = (el) =>
                !el ||
                el.classList.contains('hidden') ||
                el.classList.contains('hide') ||
                el.style.display === 'none';

            const updateAdminMode = () => {
                const keysCard = document.querySelector('.keys-card');
                const loginButtons = Array.from(document.querySelectorAll('.btn-login-compact'));
                const visibleLoginBtn = loginButtons.find((el) => {
                    if (isElementHidden(el)) return false;
                    if (window.getComputedStyle) {
                        return window.getComputedStyle(el).display !== 'none';
                    }
                    return true;
                });
                const isAdmin = Boolean(
                    (keysCard && isElementHidden(keysCard)) ||
                    (visibleLoginBtn && visibleLoginBtn.textContent && visibleLoginBtn.textContent.includes('Salir'))
                );
                if (isAdmin !== currentIsAdmin) {
                    currentIsAdmin = isAdmin;
                    document.body.classList.toggle('admin-mode', isAdmin);
                    document.documentElement.classList.toggle('admin-mode', isAdmin);
                    const leftCol = document.querySelector('.left-column');
                    if (leftCol) leftCol.classList.toggle('admin-mode', isAdmin);
                    syncViewport();
                }
            };

            // Limpieza de cualquier rastro previo de barra neón sintética
            document.querySelectorAll('.neon-scrollbar-track').forEach((el) => el.remove());

            // Asegurar que cualquier clic en el botón de subida manual active el selector si no fue interceptado
            document.addEventListener('click', (e) => {
                const uploadBtn = e.target.closest('.icon-button-wrapper > button:first-child, .file-upload-zone [aria-label*="Upload"]');
                if (uploadBtn && uploadBtn.closest('.upload-card, .file-upload-zone')) {
                    if (!e.target.matches('input[type="file"]') && !e.target.closest('.upload-container')) {
                        const fileInput = uploadBtn.querySelector('input[type="file"]') || document.querySelector('.file-upload-zone input[type="file"]');
                        if (fileInput) {
                            fileInput.click();
                        }
                    }
                }
            });

            syncViewport();
            hookParentIframe();
            updateAdminMode();
            syncIframeSize();
            setTimeout(() => { syncViewport(); hookParentIframe(); updateAdminMode(); syncIframeSize(); }, 120);
            setTimeout(() => { syncViewport(); hookParentIframe(); updateAdminMode(); syncIframeSize(); }, 500);

            let rafId = 0;
            let resizeTimer = null;
            const onViewportChange = () => {
                if (rafId) cancelAnimationFrame(rafId);
                rafId = requestAnimationFrame(() => {
                    requestParentPageInfo();
                    syncViewport();
                    hookParentIframe();
                    updateAdminMode();
                    syncIframeSize();
                    centerAdminModal();
                });
                if (resizeTimer) clearTimeout(resizeTimer);
                resizeTimer = setTimeout(() => {
                    requestParentPageInfo();
                    syncIframeSize();
                    centerAdminModal();
                }, 120);
            };

            window.addEventListener('resize', onViewportChange, { passive: true });
            if (window.visualViewport) {
                window.visualViewport.addEventListener('resize', onViewportChange, { passive: true });
            }
            window.addEventListener('orientationchange', onViewportChange, { passive: true });

            // Observer reactivo para el modal de autenticación (re-centra cuando Gradio cambia visibilidad o mensajes)
            const attachModalObserver = () => {
                const modalOverlay = document.querySelector('.modal-overlay');
                if (!modalOverlay || modalOverlay.__transcriptorModalObserverAttached || !('MutationObserver' in window)) return;
                modalOverlay.__transcriptorModalObserverAttached = true;
                let modalMoRaf = 0;
                const modalMo = new MutationObserver(() => {
                    if (modalMoRaf) return;
                    modalMoRaf = requestAnimationFrame(() => {
                        modalMoRaf = 0;
                        centerAdminModal();
                    });
                });
                modalMo.observe(modalOverlay, {
                    childList: true,
                    subtree: true,
                    attributes: true,
                    attributeFilter: ['class', 'style', 'hidden']
                });
            };
            attachModalObserver();
            setTimeout(attachModalObserver, 400);

            // Observer reactivo para la columna izquierda (modo admin)
            let colMoRaf = 0;
            const leftCol = document.querySelector('.left-column');
            if (leftCol && 'MutationObserver' in window) {
                const colMo = new MutationObserver((mutations) => {
                    const hasRelevantMutation = mutations.some((m) => {
                        const t = m.target;
                        return !(t && t.closest && t.closest('.upload-loading-overlay, .file-status-strip'));
                    });
                    if (!hasRelevantMutation || colMoRaf) return;
                    colMoRaf = requestAnimationFrame(() => {
                        colMoRaf = 0;
                        updateAdminMode();
                    });
                });
                colMo.observe(leftCol, {
                    childList: true,
                    subtree: true,
                    attributes: true,
                    attributeFilter: ['style', 'class', 'hidden']
                });
            }

            // Escuchar clics en botones de login/logout/modal para actualizar modo admin inmediatamente
            document.addEventListener('click', (e) => {
                const btn = e.target && e.target.closest ? e.target.closest('.btn-login-compact, #btn_submit_login, .btn-login-submit, .btn-modal-close, .btn-secondary') : null;
                if (btn) {
                    setTimeout(updateAdminMode, 150);
                    setTimeout(updateAdminMode, 500);
                    setTimeout(updateAdminMode, 1000);
                }
            }, true);

            // Escuchar tecla Enter en el campo de PIN del modal de login
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' && e.target && e.target.matches('input[type="password"]')) {
                    setTimeout(updateAdminMode, 200);
                    setTimeout(updateAdminMode, 600);
                    setTimeout(updateAdminMode, 1200);
                }
            }, true);

            // Detectar cambio de escala DPI al arrastrar la ventana entre monitor externo (100%) y laptop (125%/150%)
            const watchDpiChange = () => {
                const mq = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
                const handler = () => {
                    onViewportChange();
                    setTimeout(onViewportChange, 60);
                    setTimeout(onViewportChange, 180);
                    watchDpiChange();
                };
                if (mq.addEventListener) {
                    mq.addEventListener('change', handler, { once: true });
                }
            };
            watchDpiChange();

            // 3. Extracción y Compresión de Audio en el Navegador y Soporte Drag & Drop Continuo
            // ── ESTADO GLOBAL DE EXTRACCIÓN, SUBIDA Y COLA DE TRANSCRIPCIÓN ──
            let isExtractingAudio = false;
            let isUploadingFiles = false;
            let activeUploadCount = 0;
            let isTranscriptionQueued = false;
            let isAutoTriggeringTranscription = false;
            let queueTriggerTimer = null;
            let abortCurrentOptimization = false;
            let uploadGenerationId = 0;
            let uploadSessionToken = 0;
            let currentUploadTotalBytes = 0;
            let lastFileStatusStats = null;
            let progressSyncRaf = 0;

            window.__abortOptimization = () => {
                abortCurrentOptimization = true;
                console.log('[Transcriptor] Omitiendo optimización a petición del usuario. Pasando a subida directa...');
                const overlay = document.querySelector('.upload-loading-overlay');
                if (overlay) {
                    const txt = overlay.querySelector('.upload-loading-subtext');
                    if (txt) txt.textContent = '⚡ Omitiendo optimización... Subiendo original';
                }
            };

            const getTranscribeButton = () => {
                const btn = document.querySelector('#btn_transcribe');
                if (!btn) return null;
                if (btn.closest('.modal-dialog, .result-card')) return null;
                return btn;
            };

            const isTranscribeButtonInteractable = (btn) => {
                if (!btn) return false;
                if (btn.disabled || isElementHidden(btn)) return false;
                if (btn.closest('.modal-dialog, .result-card')) return false;
                return true;
            };

            const updateQueueButtonVisual = () => {
                const btn = getTranscribeButton();
                if (!btn) return;
                if (isTranscriptionQueued && isTranscribeButtonInteractable(btn)) {
                    btn.classList.add('btn-transcribe-queued');
                    btn.setAttribute('data-queue-label', '⏳ En cola (iniciará al terminar subida)');
                    btn.title = 'Haz clic para cancelar la ejecución en cola';

                    // Actualizar badges en overlays abiertos
                    document.querySelectorAll('.upload-loading-overlay .upload-loading-info').forEach((info) => {
                        if (!info.querySelector('.upload-loading-queue-badge')) {
                            const badge = document.createElement('div');
                            badge.className = 'upload-loading-queue-badge';
                            badge.textContent = '⏳ Transcripción en cola: iniciará automáticamente al completar';
                            info.appendChild(badge);
                        }
                    });
                } else {
                    btn.classList.remove('btn-transcribe-queued');
                    btn.removeAttribute('data-queue-label');
                    btn.title = '';
                    document.querySelectorAll('.upload-loading-queue-badge').forEach((el) => el.remove());
                }
            };

            const setStatusStripNodes = (strip, contentClass, nodes) => {
                const wrapper = document.createElement('div');
                wrapper.className = contentClass ? `status-strip-content ${contentClass}` : 'status-strip-content';
                nodes.forEach((node) => {
                    if (node) wrapper.appendChild(node);
                });
                strip.replaceChildren(wrapper);
            };

            const makeSpan = (className, text) => {
                const el = document.createElement('span');
                if (className) el.className = className;
                el.textContent = text;
                return el;
            };

            const checkAndExecuteQueue = () => {
                if (!isTranscriptionQueued) return;
                if (isExtractingAudio || isUploadingFiles || activeUploadCount > 0) return;

                if (queueTriggerTimer) clearTimeout(queueTriggerTimer);
                queueTriggerTimer = setTimeout(() => {
                    if (!isTranscriptionQueued) return;
                    if (isExtractingAudio || isUploadingFiles || activeUploadCount > 0) return;

                    const btn = getTranscribeButton();
                    if (!isTranscribeButtonInteractable(btn)) {
                        isTranscriptionQueued = false;
                        updateQueueButtonVisual();
                        return;
                    }

                    console.log('[Transcriptor] Ejecutando automáticamente transcripción en cola.');
                    isTranscriptionQueued = false;
                    updateQueueButtonVisual();

                    const strip = document.querySelector('.file-status-strip');
                    if (strip) {
                        setStatusStripNodes(strip, 'is-optimized', [
                            makeSpan('status-pill success', '🚀 Cola ejecutada'),
                            makeSpan('status-text', 'Iniciando transcripción de archivos...'),
                        ]);
                    }

                    isAutoTriggeringTranscription = true;
                    btn.click();
                    setTimeout(() => {
                        isAutoTriggeringTranscription = false;
                    }, 800);
                }, 350);
            };

            const isAudioFile = (file) => {
                if (!file) return false;
                const name = (file.name || '').toLowerCase();
                const audioExts = ['.wav', '.flac', '.mp3', '.m4a', '.ogg', '.opus', '.aac', '.wma', '.aiff', '.alac'];
                return audioExts.some(ext => name.endsWith(ext)) || (file.type && file.type.startsWith('audio/'));
            };

            const isVideoFile = (file) => {
                if (!file) return false;
                if (isAudioFile(file)) return false;
                const name = (file.name || '').toLowerCase();
                const videoExts = ['.mp4', '.mov', '.mkv', '.webm', '.avi', '.m4v', '.flv', '.wmv'];
                return videoExts.some(ext => name.endsWith(ext)) || (file.type && file.type.startsWith('video/'));
            };

            // Contenedores decodificables nativamente por la Web Audio API de los navegadores (Chromium/Firefox/Safari).
            // MKV, AVI, FLV, WMV NO son decodificables en Web Audio decodeAudioData y deben subirse directamente.
            const isBrowserDecodableVideo = (file) => {
                if (!file) return false;
                const name = (file.name || '').toLowerCase();
                const decodableExts = ['.mp4', '.mov', '.m4v', '.webm'];
                return decodableExts.some(ext => name.endsWith(ext));
            };

            const formatBytes = (bytes) => {
                if (!bytes || bytes <= 0) return '0 MB';
                const mb = bytes / (1024 * 1024);
                if (mb < 0.1) return `${Math.round(bytes / 1024)} KB`;
                return `${mb.toFixed(1)} MB`;
            };

            // Sondeo ultrarrápido (<30ms) de viabilidad de optimización mediante metadatos HTML5
            const probeVideoOptimizationFeasibility = (file) => new Promise((resolve) => {
                if (!isBrowserDecodableVideo(file)) {
                    resolve({
                        canOptimize: false,
                        reason: 'Contenedor MKV/AVI/FLV no decodificable en navegador; subida directa para FFmpeg nativo'
                    });
                    return;
                }

                // Límite seguro para decodificación Web Audio en el navegador (450 MB)
                const MAX_BROWSER_DECODE_SIZE = 450 * 1024 * 1024;
                if (file.size > MAX_BROWSER_DECODE_SIZE) {
                    resolve({
                        canOptimize: false,
                        largeVideo: true,
                        reason: `Video extenso (${formatBytes(file.size)} > 450MB); subida directa para FFmpeg nativo`
                    });
                    return;
                }

                const v = document.createElement('video');
                v.preload = 'metadata';
                let isDone = false;

                const timer = setTimeout(() => {
                    if (!isDone) {
                        isDone = true;
                        cleanup();
                        resolve({ canOptimize: false, reason: 'Tiempo de sondeo de metadatos superado (subida directa)' });
                    }
                }, 600);

                const cleanup = () => {
                    clearTimeout(timer);
                    v.onloadedmetadata = null;
                    v.onerror = null;
                    if (v.src) URL.revokeObjectURL(v.src);
                    v.remove();
                };

                v.onloadedmetadata = () => {
                    if (isDone) return;
                    isDone = true;
                    const duration = v.duration;
                    cleanup();

                    if (!duration || duration <= 0 || !isFinite(duration)) {
                        resolve({ canOptimize: false, reason: 'Duración no detectable en metadatos' });
                        return;
                    }

                    // Tamaño exacto de audio PCM lineal WAV 16-bit 16kHz Mono:
                    // 16,000 muestras/seg * 2 bytes/muestra = 32,000 bytes/seg + 44 bytes de cabecera RIFF
                    const expectedWavBytes = Math.ceil(duration * 32000) + 44;

                    // Si el archivo original de video ya es menor o similar al WAV esperado (<= expectedWavBytes * 1.1):
                    // Significa que el video ya tiene bitrate ultra liviano o es más pequeño que el audio WAV sin pérdida.
                    // Convertirlo a WAV aumentaría el tamaño o no ahorraría nada.
                    if (file.size <= expectedWavBytes * 1.1) {
                        resolve({
                            canOptimize: false,
                            duration,
                            expectedWavBytes,
                            reason: `Video ya optimizado (${formatBytes(file.size)} <= WAV esperado ${formatBytes(expectedWavBytes)})`
                        });
                        return;
                    }

                    resolve({
                        canOptimize: true,
                        duration,
                        expectedWavBytes
                    });
                };

                v.onerror = () => {
                    if (isDone) return;
                    isDone = true;
                    cleanup();
                    resolve({ canOptimize: false, reason: 'Codec no reproducible en navegador' });
                };

                try {
                    v.src = URL.createObjectURL(file);
                } catch (e) {
                    cleanup();
                    resolve({ canOptimize: false, reason: 'No se pudo crear URL de objeto' });
                }
            });

            // Generador de audio sin pérdida WAV PCM 16-bit lineal (Máxima Fidelidad Acústica)
            const audioBufferToWav = (buffer) => {
                const numChannels = 1;
                const sampleRate = buffer.sampleRate;
                const bitDepth = 16;
                const bytesPerSample = bitDepth / 8;
                const blockAlign = numChannels * bytesPerSample;
                const dataSize = buffer.length * blockAlign;
                const headerSize = 44;
                const totalSize = headerSize + dataSize;
                const arrayBuffer = new ArrayBuffer(totalSize);
                const view = new DataView(arrayBuffer);

                const writeString = (offset, str) => {
                    for (let i = 0; i < str.length; i++) {
                        view.setUint8(offset + i, str.charCodeAt(i));
                    }
                };

                writeString(0, 'RIFF');
                view.setUint32(4, 36 + dataSize, true);
                writeString(8, 'WAVE');
                writeString(12, 'fmt ');
                view.setUint32(16, 16, true);
                view.setUint16(20, 1, true); // PCM format
                view.setUint16(22, numChannels, true);
                view.setUint32(24, sampleRate, true);
                view.setUint32(28, sampleRate * blockAlign, true);
                view.setUint16(32, blockAlign, true);
                view.setUint16(34, bitDepth, true);
                writeString(36, 'data');
                view.setUint32(40, dataSize, true);

                const samples = new Int16Array(arrayBuffer, 44, buffer.length);
                const ch0 = buffer.getChannelData(0);
                for (let i = 0; i < buffer.length; i++) {
                    const s = Math.max(-1, Math.min(1, ch0[i]));
                    samples[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
                }
                return new Blob([arrayBuffer], { type: 'audio/wav' });
            };

            const extractAudioFromVideo = async (file, onProgress) => {
                if (onProgress) onProgress('Leyendo video en memoria...');
                const ab = await file.arrayBuffer();
                const AudioCtxClass = window.AudioContext || window.webkitAudioContext;
                if (!AudioCtxClass) {
                    throw new Error('Web Audio no soportado');
                }
                const ctx = new AudioCtxClass();
                let decoded;
                try {
                    if (onProgress) onProgress('Decodificando pista de audio sin pérdida...');
                    decoded = await ctx.decodeAudioData(ab);
                } finally {
                    if (ctx.close) ctx.close().catch(() => {});
                }

                // Resamplear a 16kHz mono (estándar de oro universal sin pérdida acústica para WhisperX, Deepgram y AssemblyAI)
                if (onProgress) onProgress('Generando audio lineal WAV PCM 16 kHz (Máxima Fidelidad)...');
                const targetRate = 16000;
                const targetLength = Math.max(1, Math.ceil(decoded.duration * targetRate));
                const offlineCtx = new OfflineAudioContext(1, targetLength, targetRate);
                const source = offlineCtx.createBufferSource();
                source.buffer = decoded;
                source.connect(offlineCtx.destination);
                source.start(0);
                const resampled = await offlineCtx.startRendering();

                // Generar archivo WAV PCM de 16 bits sin pérdida adicional
                const audioBlob = audioBufferToWav(resampled);
                const baseName = file.name.substring(0, file.name.lastIndexOf('.')) || file.name;
                return new File([audioBlob], `${baseName}.wav`, {
                    type: 'audio/wav',
                    lastModified: Date.now()
                });
            };

            const updateFileStatusStrip = (zone, stats) => {
                lastFileStatusStats = stats && stats.processed ? stats : null;
                const strip = document.querySelector('.file-status-strip');
                if (!strip) return;

                if (!stats || !stats.processed) {
                    setStatusStripNodes(strip, '', [
                        makeSpan('status-formats', 'Formatos: WAV, FLAC, M4A, MP3, MP4, MKV, WEBM'),
                        makeSpan('status-dot', '·'),
                        makeSpan('status-hint', '⚡ Audio sin pérdida (Lossless)'),
                    ]);
                    return;
                }

                if (stats.success) {
                    const textSpan = document.createElement('span');
                    textSpan.className = 'status-text';
                    textSpan.appendChild(document.createTextNode(`${stats.origMb} ➔ `));
                    const boldMb = document.createElement('b');
                    boldMb.textContent = String(stats.optMb || '');
                    textSpan.appendChild(boldMb);
                    textSpan.appendChild(document.createTextNode(` (${stats.savingsPct}% menos subida)`));

                    setStatusStripNodes(strip, 'is-optimized', [
                        makeSpan('status-pill success', '⚡ WAV 16 kHz (Sin pérdida)'),
                        textSpan,
                    ]);
                } else if (stats.largeVideo) {
                    const textSpan = document.createElement('span');
                    textSpan.className = 'status-text';
                    textSpan.appendChild(document.createTextNode('La IA solo necesita el audio · Sube más rápido con '));
                    const link = document.createElement('a');
                    link.href = 'https://github.com/Klopezxd/audio-extractor/releases/tag/latest';
                    link.target = '_blank';
                    link.rel = 'noopener noreferrer';
                    link.className = 'status-strip-link';
                    link.title = 'Ver código fuente, guía de uso y descargar extraer_audio.bat en GitHub Releases';
                    link.textContent = 'extraer_audio.bat ↗';
                    textSpan.appendChild(link);

                    setStatusStripNodes(strip, 'is-server', [
                        makeSpan('status-pill server', `⚡ Video extenso (${stats.origMb})`),
                        textSpan,
                    ]);
                } else if (stats.directUpload) {
                    const msg = isUploadingFiles
                        ? `Subiendo ${stats.count} archivo(s) al servidor · Extracción nativa al completar`
                        : `${stats.count} archivo(s) listos · Extracción nativa en servidor`;
                    setStatusStripNodes(strip, 'is-server', [
                        makeSpan('status-pill server', `⚡ Subida directa (${stats.origMb})`),
                        makeSpan('status-text', msg),
                    ]);
                } else {
                    setStatusStripNodes(strip, 'is-server', [
                        makeSpan('status-pill server', `⚡ Subida directa (${stats.origMb})`),
                        makeSpan('status-text', 'Extracción de audio en servidor'),
                    ]);
                }
            };

            const refreshFileStatusStrip = () => {
                if (lastFileStatusStats) {
                    updateFileStatusStrip(null, lastFileStatusStats);
                }
            };

            const renderOptimizationBadge = (zone, stats) => {
                updateFileStatusStrip(zone, stats);
            };

            const getUploadZone = (zone) => {
                if (zone && zone.classList && zone.classList.contains('file-upload-zone')) return zone;
                return document.querySelector('.file-upload-zone') || zone;
            };

            const createQueueBadgeNode = () => {
                const badge = document.createElement('div');
                badge.className = 'upload-loading-queue-badge';
                badge.textContent = '⏳ Transcripción en cola: iniciará automáticamente al completar';
                return badge;
            };

            const updateExtractingOverlay = (zone, current, total, fileName, stageText) => {
                const targetZone = getUploadZone(zone);
                if (!targetZone) return;
                let overlay = targetZone.querySelector('.upload-loading-overlay');
                if (!overlay) {
                    overlay = document.createElement('div');
                    overlay.className = 'upload-loading-overlay';
                    overlay.addEventListener('click', (e) => e.stopPropagation());
                    targetZone.appendChild(overlay);
                }
                overlay.classList.remove('is-uploading');

                const dismissBtn = document.createElement('button');
                dismissBtn.type = 'button';
                dismissBtn.className = 'overlay-dismiss-btn';
                dismissBtn.title = 'Omitir optimización y subir archivo original';
                dismissBtn.textContent = '✕';
                dismissBtn.addEventListener('click', () => {
                    if (window.__abortOptimization) window.__abortOptimization();
                });

                const body = document.createElement('div');
                body.className = 'upload-overlay-body';

                const spinner = document.createElement('div');
                spinner.className = 'upload-spinner';

                const info = document.createElement('div');
                info.className = 'upload-loading-info';

                const loadingText = document.createElement('div');
                loadingText.className = 'upload-loading-text';
                loadingText.textContent = `⚡ Optimizando video (${current}/${total})...`;

                const loadingSubtext = document.createElement('div');
                loadingSubtext.className = 'upload-loading-subtext';
                loadingSubtext.textContent = `${stageText || 'Extrayendo audio localmente'} · ${fileName || ''}`;

                info.appendChild(loadingText);
                info.appendChild(loadingSubtext);
                if (isTranscriptionQueued) {
                    info.appendChild(createQueueBadgeNode());
                }

                const skipBtn = document.createElement('button');
                skipBtn.type = 'button';
                skipBtn.className = 'btn-skip-optimization';
                skipBtn.textContent = '⚡ Omitir y subir directo';
                skipBtn.addEventListener('click', () => {
                    if (window.__abortOptimization) window.__abortOptimization();
                });
                info.appendChild(skipBtn);

                body.appendChild(spinner);
                body.appendChild(info);
                overlay.replaceChildren(dismissBtn, body);
            };

            const showUploadOverlay = (zone, stats, title, sub) => {
                const targetZone = getUploadZone(zone);
                if (!targetZone) return;
                let overlay = targetZone.querySelector('.upload-loading-overlay');
                if (!overlay) {
                    overlay = document.createElement('div');
                    overlay.className = 'upload-loading-overlay';
                    overlay.addEventListener('click', (e) => e.stopPropagation());
                    targetZone.appendChild(overlay);
                }
                overlay.classList.add('is-uploading');

                let defaultTitle = '⬆ Subiendo archivos al servidor...';
                let defaultSub = 'Transfiriendo a Hugging Face Space';

                if (stats && stats.success) {
                    defaultTitle = `⚡ ¡Audio sin pérdida extraído! ${stats.origMb} ➔ ${stats.optMb} (-${stats.savingsPct}%)`;
                    defaultSub = '⬆ Subiendo WAV PCM 16 kHz · Máxima fidelidad acústica';
                } else if (stats && stats.largeVideo) {
                    defaultTitle = `⬆ Subiendo video (${stats.origMb})...`;
                    defaultSub = 'La IA solo necesita el audio · Descarga extraer_audio.bat en GitHub para subir más rápido';
                } else if (stats && stats.directUpload) {
                    defaultTitle = `⬆ Subiendo ${stats.count} archivo(s) (${stats.origMb})...`;
                    defaultSub = 'Subida directa · Extracción nativa con FFmpeg en servidor';
                } else if (stats && stats.mb) {
                    defaultTitle = stats.anyAudio ? '⬆ Subiendo audio al servidor...' : `Subiendo ${stats.count} archivo(s)...`;
                    defaultSub = `${stats.mb} · Transfiriendo a Hugging Face Space`;
                }

                const body = document.createElement('div');
                body.className = 'upload-overlay-body';

                const spinner = document.createElement('div');
                spinner.className = 'upload-spinner';

                const info = document.createElement('div');
                info.className = 'upload-loading-info';

                const loadingText = document.createElement('div');
                loadingText.className = 'upload-loading-text';
                loadingText.textContent = title || defaultTitle;

                const loadingSubtext = document.createElement('div');
                loadingSubtext.className = 'upload-loading-subtext';
                loadingSubtext.textContent = sub || defaultSub;

                info.appendChild(loadingText);
                info.appendChild(loadingSubtext);

                const progressRow = document.createElement('div');
                progressRow.className = 'upload-progress-row';

                const progressTrack = document.createElement('div');
                progressTrack.className = 'upload-progress-track is-indeterminate';
                const progressFill = document.createElement('div');
                progressFill.className = 'upload-progress-fill';
                progressTrack.appendChild(progressFill);

                const progressLabel = document.createElement('span');
                progressLabel.className = 'upload-progress-label';
                progressLabel.textContent = '0% · Iniciando...';

                progressRow.appendChild(progressTrack);
                progressRow.appendChild(progressLabel);
                info.appendChild(progressRow);

                if (isTranscriptionQueued) {
                    info.appendChild(createQueueBadgeNode());
                }

                body.appendChild(spinner);
                body.appendChild(info);
                overlay.__lastProgressKey = '';
                overlay.replaceChildren(body);
                syncUploadProgressUI();
            };

            const syncUploadProgressUI = () => {
                const overlay = document.querySelector('.upload-loading-overlay.is-uploading');
                if (!overlay) return;
                const track = overlay.querySelector('.upload-progress-track');
                const fill = overlay.querySelector('.upload-progress-fill');
                const label = overlay.querySelector('.upload-progress-label');
                if (!track || !fill || !label) return;

                const rawWidth = document.documentElement.style.getPropertyValue('--upload-progress-width') || '0%';
                const pct = Math.max(0, Math.min(100, parseFloat(rawWidth) || 0));

                let nextMode = 'determinate';
                let nextWidth = '';
                let nextLabel = '';

                if (pct <= 0.1) {
                    nextMode = 'indeterminate';
                    nextLabel = currentUploadTotalBytes > 0
                        ? `0% · ${formatBytes(currentUploadTotalBytes)}`
                        : '0% · Iniciando...';
                } else if (pct >= 99.9) {
                    nextWidth = '100.0%';
                    nextLabel = '100% · Finalizando...';
                } else {
                    const steppedPct = Math.round(pct * 2) / 2;
                    nextWidth = `${steppedPct.toFixed(1)}%`;
                    if (currentUploadTotalBytes > 0) {
                        const uploadedBytes = (pct / 100) * currentUploadTotalBytes;
                        nextLabel = `${Math.round(pct)}% · ${formatBytes(uploadedBytes)} / ${formatBytes(currentUploadTotalBytes)}`;
                    } else {
                        nextLabel = `${Math.round(pct)}%`;
                    }
                }

                const nextKey = `${nextMode}|${nextWidth}|${nextLabel}`;
                if (overlay.__lastProgressKey === nextKey) return;
                overlay.__lastProgressKey = nextKey;

                if (nextMode === 'indeterminate') {
                    if (!track.classList.contains('is-indeterminate')) {
                        track.classList.add('is-indeterminate');
                    }
                    if (fill.style.width) {
                        fill.style.removeProperty('width');
                    }
                } else {
                    if (track.classList.contains('is-indeterminate')) {
                        track.classList.remove('is-indeterminate');
                    }
                    if (fill.style.width !== nextWidth) {
                        fill.style.width = nextWidth;
                    }
                }

                if (label.textContent !== nextLabel) {
                    label.textContent = nextLabel;
                }
            };

            if ('MutationObserver' in window && !window.__transcriptorProgressObserver) {
                window.__transcriptorProgressObserver = new MutationObserver(() => {
                    if (!isUploadingFiles || progressSyncRaf) return;
                    progressSyncRaf = requestAnimationFrame(() => {
                        progressSyncRaf = 0;
                        if (isUploadingFiles) {
                            syncUploadProgressUI();
                        }
                    });
                });
                window.__transcriptorProgressObserver.observe(document.documentElement, {
                    attributes: true,
                    attributeFilter: ['style'],
                });
            }

            const hideUploadOverlay = () => {
                if (progressSyncRaf) {
                    cancelAnimationFrame(progressSyncRaf);
                    progressSyncRaf = 0;
                }
                document.querySelectorAll('.upload-loading-overlay').forEach((el) => el.remove());
            };

            // Observador DOM en tiempo real: cierra el overlay en cuanto Gradio finalice la subida y monte los archivos
            const observeUploadZone = () => {
                const zone = document.querySelector('.file-upload-zone, .upload-card');
                if (!zone || zone.__transcriptorObserverAttached) return;
                zone.__transcriptorObserverAttached = true;
                let uploadZoneMoRaf = 0;
                const mo = new MutationObserver((mutations) => {
                    if (isExtractingAudio || activeUploadCount > 0) return;
                    const hasNonOverlayMutation = mutations.some((m) => {
                        const t = m.target;
                        return !(t && t.closest && t.closest('.upload-loading-overlay'));
                    });
                    if (!hasNonOverlayMutation || uploadZoneMoRaf) return;
                    uploadZoneMoRaf = requestAnimationFrame(() => {
                        uploadZoneMoRaf = 0;
                        if (isExtractingAudio || activeUploadCount > 0) return;
                        const isGradioUploading = !!zone.querySelector('.uploading');
                        const hasPreview = zone.querySelector('.file-preview-holder, table.file-preview, [data-testid="file-preview"], .icon-button-wrapper, .filename, table');
                        if (hasPreview && !isGradioUploading) {
                            isUploadingFiles = false;
                            hideUploadOverlay();
                            refreshFileStatusStrip();
                            checkAndExecuteQueue();
                        }
                    });
                });
                mo.observe(zone, { childList: true, subtree: true });
            };
            observeUploadZone();
            setInterval(observeUploadZone, 1000);

            const handleFilesUploadStart = (zone, files, optStats) => {
                if (!files || files.length === 0) return;
                const myToken = ++uploadSessionToken;
                isUploadingFiles = true;
                document.documentElement.style.setProperty('--upload-progress-width', '0%');
                let totalBytes = 0;
                let anyAudio = false;
                for (let i = 0; i < files.length; i++) {
                    totalBytes += files[i].size || 0;
                    if (isAudioFile(files[i])) {
                        anyAudio = true;
                    }
                }
                currentUploadTotalBytes = totalBytes;
                const mb = formatBytes(totalBytes);
                if (optStats && optStats.processed) {
                    updateFileStatusStrip(zone, optStats);
                    showUploadOverlay(zone, optStats);
                } else {
                    const stats = { count: files.length, mb, anyAudio };
                    showUploadOverlay(zone, stats);
                }
                // Verificación de arranque: solo limpia si Gradio rechazó el archivo antes de iniciar la subida real
                setTimeout(() => {
                    if (myToken !== uploadSessionToken) return;
                    const currentZone = getUploadZone(zone);
                    const hasGradioUpload = !!(currentZone && currentZone.querySelector('.uploading'));
                    if (!isExtractingAudio && activeUploadCount === 0 && !hasGradioUpload) {
                        isUploadingFiles = false;
                        hideUploadOverlay();
                        refreshFileStatusStrip();
                        checkAndExecuteQueue();
                    }
                }, 2500);
            };

            const processFilesWithAudioExtraction = async (zone, files) => {
                isExtractingAudio = true;
                abortCurrentOptimization = false;
                try {
                    const fileArray = Array.from(files || []);
                    if (fileArray.length === 0) {
                        return { files: fileArray, stats: null };
                    }

                    // 1. Sondeo rápido de viabilidad (milisegundos): detecta de inmediato archivos no optimizables
                    updateExtractingOverlay(zone, 1, fileArray.length, 'Analizando archivos...', 'Detectando formato y tamaño...');

                    const feasibilityList = [];
                    for (let i = 0; i < fileArray.length; i++) {
                        const f = fileArray[i];
                        if (isAudioFile(f)) {
                            feasibilityList.push({ file: f, canOptimize: false, isAudio: true });
                        } else if (!isVideoFile(f)) {
                            feasibilityList.push({ file: f, canOptimize: false });
                        } else {
                            const feas = await probeVideoOptimizationFeasibility(f);
                            feasibilityList.push({ file: f, ...feas });
                        }
                    }

                    const optimizableItems = feasibilityList.filter(item => item.canOptimize);

                    // Si ningún archivo se puede optimizar en el navegador (por ser MKV, audio directo o video ya liviano),
                    // pasar de inmediato a la subida directa sin demoras artificiales
                    if (optimizableItems.length === 0) {
                        hideUploadOverlay();
                        const totalBytes = fileArray.reduce((acc, f) => acc + f.size, 0);
                        const anyLarge = feasibilityList.some(item => item.largeVideo);
                        const stats = {
                            processed: true,
                            success: false,
                            largeVideo: anyLarge,
                            directUpload: true,
                            count: fileArray.length,
                            origMb: formatBytes(totalBytes),
                            reason: 'Archivos aptos para subida directa (extracción optimizada en servidor)'
                        };
                        return { files: fileArray, stats };
                    }

                    // 2. Extracción de audio únicamente para los archivos que realmente se benefician
                    const processed = [];
                    let currentOptimizedIdx = 0;
                    let totalOrigBytes = 0;
                    let totalOptBytes = 0;
                    let anyOptimized = false;
                    let anyLargeVideo = false;

                    for (let i = 0; i < feasibilityList.length; i++) {
                        const item = feasibilityList[i];
                        const f = item.file;
                        totalOrigBytes += f.size;
                        const origMb = formatBytes(f.size);

                        if (abortCurrentOptimization) {
                            console.log(`[Transcriptor] Optimización omitida para ${f.name}. Subiendo original.`);
                            totalOptBytes += f.size;
                            processed.push(f);
                            continue;
                        }

                        if (!item.canOptimize) {
                            if (item.largeVideo) anyLargeVideo = true;
                            totalOptBytes += f.size;
                            console.log(`[Transcriptor] Subida directa sin extracción local: ${f.name} (${origMb}). Motivo: ${item.reason || 'No optimizable en cliente'}`);
                            processed.push(f);
                            continue;
                        }

                        currentOptimizedIdx++;
                        updateExtractingOverlay(
                            zone,
                            currentOptimizedIdx,
                            optimizableItems.length,
                            `${f.name} (${origMb})`,
                            'Decodificando pista de audio sin pérdida...'
                        );

                        try {
                            const audioFile = await extractAudioFromVideo(f, (stageText) => {
                                updateExtractingOverlay(zone, currentOptimizedIdx, optimizableItems.length, `${f.name} (${origMb})`, stageText);
                            });

                            const audioMb = formatBytes(audioFile.size);
                            if (audioFile.size < f.size) {
                                const savedBytes = f.size - audioFile.size;
                                const savings = Math.max(0, Math.round((savedBytes / f.size) * 100));
                                totalOptBytes += audioFile.size;
                                anyOptimized = true;
                                console.log(`[Transcriptor] Optimización exitosa: ${f.name} (${origMb}) -> ${audioFile.name} (${audioMb}, -${savings}%)`);
                                processed.push(audioFile);
                            } else {
                                totalOptBytes += f.size;
                                console.log(`[Transcriptor] El archivo original (${origMb}) ya era más ligero que el audio. Conservando original.`);
                                processed.push(f);
                            }
                        } catch (err) {
                            console.warn(`[Transcriptor] No se pudo extraer audio local de ${f.name}, subiendo original:`, err);
                            totalOptBytes += f.size;
                            processed.push(f);
                        }
                    }

                    const savedBytes = Math.max(0, totalOrigBytes - totalOptBytes);
                    const savingsPct = totalOrigBytes > 0 ? Math.round((savedBytes / totalOrigBytes) * 100) : 0;

                    const stats = {
                        processed: true,
                        success: anyOptimized && savingsPct > 0,
                        largeVideo: anyLargeVideo && !anyOptimized,
                        origTotal: totalOrigBytes,
                        optTotal: totalOptBytes,
                        savedBytes: savedBytes,
                        savingsPct: savingsPct,
                        origMb: formatBytes(totalOrigBytes),
                        optMb: formatBytes(totalOptBytes),
                        savedMb: formatBytes(savedBytes),
                    };

                    return { files: processed, stats };
                } finally {
                    isExtractingAudio = false;
                }
            };

            // Multi-Network Hook (Fetch y XHR) acotado al origen actual para ocultar el overlay al finalizar upload
            const isGradioUploadRequest = (rawUrl, body) => {
                try {
                    const parsed = new URL(String(rawUrl || ''), window.location.href);
                    if (parsed.origin !== window.location.origin) return false;
                    if (/(?:^|\/)(?:gradio_api\/)?upload(?:\/|$)/.test(parsed.pathname)) {
                        return true;
                    }
                    return body instanceof FormData || body instanceof Blob || body instanceof File;
                } catch {
                    return false;
                }
            };

            const beginUploadRequest = () => {
                activeUploadCount++;
                isUploadingFiles = true;
            };

            const finishUploadRequest = (immediate = false) => {
                const complete = () => {
                    activeUploadCount = Math.max(0, activeUploadCount - 1);
                    if (activeUploadCount === 0 && !isExtractingAudio) {
                        isUploadingFiles = false;
                        hideUploadOverlay();
                        refreshFileStatusStrip();
                        if (!immediate) checkAndExecuteQueue();
                    }
                };
                if (immediate) {
                    complete();
                } else {
                    setTimeout(complete, 300);
                }
            };

            if (!window.__transcriptorHookedFetch && window.fetch) {
                window.__transcriptorHookedFetch = true;
                const origFetch = window.fetch;
                window.fetch = async function(...args) {
                    const url = typeof args[0] === 'string' ? args[0] : (args[0] && args[0].url ? args[0].url : '');
                    const body = args[1] ? args[1].body : undefined;
                    const isUpload = isGradioUploadRequest(url, body);
                    if (isUpload) beginUploadRequest();
                    try {
                        const res = await origFetch.apply(this, args);
                        if (isUpload) finishUploadRequest(false);
                        return res;
                    } catch (err) {
                        if (isUpload) finishUploadRequest(true);
                        throw err;
                    }
                };
            }

            if (!window.__transcriptorHookedXHR && window.XMLHttpRequest) {
                window.__transcriptorHookedXHR = true;
                const origOpen = XMLHttpRequest.prototype.open;
                const origSend = XMLHttpRequest.prototype.send;
                XMLHttpRequest.prototype.open = function(method, url, ...rest) {
                    this.__transcriptorUrl = String(url || '');
                    return origOpen.call(this, method, url, ...rest);
                };
                XMLHttpRequest.prototype.send = function(...args) {
                    const url = this.__transcriptorUrl || '';
                    const isUpload = isGradioUploadRequest(url, args[0]);
                    if (isUpload) {
                        beginUploadRequest();
                        let finalized = false;
                        const onEnd = () => {
                            if (finalized) return;
                            finalized = true;
                            finishUploadRequest(false);
                        };
                        this.addEventListener('loadend', onEnd, { once: true });
                        try {
                            return origSend.apply(this, args);
                        } catch (err) {
                            finalized = true;
                            finishUploadRequest(true);
                            throw err;
                        }
                    }
                    return origSend.apply(this, args);
                };
            }

            // Interceptar clic exclusivamente en #btn_transcribe visible/habilitado para poner en cola
            document.addEventListener('click', (e) => {
                if (e.target && e.target.closest && e.target.closest('#btn_stop_transcribe')) {
                    return;
                }
                const btn = e.target && e.target.closest ? e.target.closest('#btn_transcribe') : null;
                if (!isTranscribeButtonInteractable(btn)) return;

                if (isAutoTriggeringTranscription) {
                    // Clic automático generado por la cola al estar todo listo: permitir que fluya a Gradio
                    return;
                }

                if (isExtractingAudio || isUploadingFiles || activeUploadCount > 0) {
                    e.preventDefault();
                    e.stopImmediatePropagation();

                    if (isTranscriptionQueued) {
                        isTranscriptionQueued = false;
                        updateQueueButtonVisual();
                        console.log('[Transcriptor] Cola de transcripción cancelada por el usuario.');
                    } else {
                        isTranscriptionQueued = true;
                        updateQueueButtonVisual();
                        console.log('[Transcriptor] Transcripción agregada a la cola. Iniciará al completar la subida.');
                    }
                    return;
                }
            }, true);

            // Detectar selección de archivos vía botón [ ↑ ] o clic en selector
            document.addEventListener('change', async (e) => {
                const target = e.target;
                if (target && target.type === 'file' && target.closest('.file-upload-zone, .upload-card')) {
                    if (target.__audioExtracted) {
                        delete target.__audioExtracted;
                        return;
                    }

                    const originalFiles = Array.from(target.files || []);
                    if (!originalFiles.length) return;

                    const zone = target.closest('.file-upload-zone, .upload-card');
                    const hasVideo = originalFiles.some(isVideoFile);

                    if (!hasVideo) {
                        renderOptimizationBadge(zone, null);
                        handleFilesUploadStart(zone, target.files, null);
                        return;
                    }

                    // Interceptar antes de que Gradio comience la subida del video pesado
                    e.stopImmediatePropagation();
                    e.preventDefault();
                    const myGen = uploadGenerationId;

                    try {
                        const { files: processedFiles, stats } = await processFilesWithAudioExtraction(zone, originalFiles);
                        if (myGen !== uploadGenerationId) {
                            hideUploadOverlay();
                            return;
                        }
                        renderOptimizationBadge(zone, stats);
                        const dt = new DataTransfer();
                        processedFiles.forEach((f) => dt.items.add(f));
                        target.files = dt.files;
                        target.__audioExtracted = true;
                        handleFilesUploadStart(zone, dt.files, stats);
                        target.dispatchEvent(new Event('change', { bubbles: true }));
                    } catch (err) {
                        if (myGen !== uploadGenerationId) {
                            hideUploadOverlay();
                            return;
                        }
                        console.warn('[Transcriptor] Fallback a subida original:', err);
                        renderOptimizationBadge(zone, {
                            processed: true,
                            success: false,
                            origMb: formatBytes(originalFiles.reduce((acc, f) => acc + f.size, 0)),
                            reason: err.message
                        });
                        target.__audioExtracted = true;
                        handleFilesUploadStart(zone, target.files, null);
                        target.dispatchEvent(new Event('change', { bubbles: true }));
                    }
                }
            }, true);

            const getUploadInput = (zone) => {
                if (!zone) return null;
                return zone.querySelector('input[type="file"]') || document.querySelector('.file-upload-zone input[type="file"]');
            };

            const isFileInputTarget = (e) => {
                return e.target && e.target.closest ? e.target.closest('.file-upload-zone, .upload-card') : null;
            };

            document.addEventListener('dragover', (e) => {
                const zone = isFileInputTarget(e);
                if (zone && e.dataTransfer && e.dataTransfer.types && Array.from(e.dataTransfer.types).includes('Files')) {
                    e.preventDefault();
                    e.stopPropagation();
                    e.dataTransfer.dropEffect = 'copy';
                    zone.classList.add('drag-over-active');
                }
            }, true);

            document.addEventListener('dragleave', (e) => {
                const zone = isFileInputTarget(e);
                if (zone && (!e.relatedTarget || !zone.contains(e.relatedTarget))) {
                    zone.classList.remove('drag-over-active');
                }
            }, true);

            // Soporte Drag & Drop continuo con extracción de audio automática en cliente
            document.addEventListener('drop', async (e) => {
                const zone = isFileInputTarget(e);
                if (zone) {
                    zone.classList.remove('drag-over-active');
                    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                        e.preventDefault();
                        e.stopPropagation();
                        const fileInput = getUploadInput(zone);
                        if (fileInput) {
                            const rawFiles = Array.from(e.dataTransfer.files);
                            const myGen = uploadGenerationId;
                            try {
                                const { files: processedFiles, stats } = await processFilesWithAudioExtraction(zone, rawFiles);
                                if (myGen !== uploadGenerationId) {
                                    hideUploadOverlay();
                                    return;
                                }
                                renderOptimizationBadge(zone, stats);
                                const dt = new DataTransfer();
                                processedFiles.forEach((f) => dt.items.add(f));
                                fileInput.files = dt.files;
                                fileInput.__audioExtracted = true;
                                handleFilesUploadStart(zone, dt.files, stats);
                                fileInput.dispatchEvent(new Event('change', { bubbles: true }));
                            } catch (err) {
                                if (myGen !== uploadGenerationId) {
                                    hideUploadOverlay();
                                    return;
                                }
                                console.warn('[Transcriptor] Fallback drop a original:', err);
                                renderOptimizationBadge(zone, {
                                    processed: true,
                                    success: false,
                                    origMb: formatBytes(rawFiles.reduce((acc, f) => acc + f.size, 0)),
                                    reason: err.message
                                });
                                const dt = new DataTransfer();
                                rawFiles.forEach((f) => dt.items.add(f));
                                fileInput.files = dt.files;
                                fileInput.__audioExtracted = true;
                                handleFilesUploadStart(zone, dt.files, null);
                                fileInput.dispatchEvent(new Event('change', { bubbles: true }));
                            }
                        }
                    }
                }
            }, true);

            // Limpieza del badge de optimización, cancelación de decodificación en curso y reset de cola/iframe
            document.addEventListener('click', (e) => {
                const clearBtn = e.target && e.target.closest ? e.target.closest('#btn_clear, .file-upload-zone [aria-label*="Clear"], .file-upload-zone .icon-button-wrapper > button:last-child') : null;
                if (clearBtn) {
                    uploadGenerationId++;
                    uploadSessionToken++;
                    abortCurrentOptimization = true;
                    isTranscriptionQueued = false;
                    isExtractingAudio = false;
                    isUploadingFiles = false;
                    activeUploadCount = 0;
                    currentUploadTotalBytes = 0;
                    lastFileStatusStats = null;
                    document.documentElement.style.setProperty('--upload-progress-width', '0%');
                    hideUploadOverlay();
                    updateQueueButtonVisual();
                    renderOptimizationBadge(null, null);
                    setTimeout(syncIframeSize, 180);
                }
            }, true);
        }
    }
