
// ==UserScript==
// @name         rbb24 Wetter – barrierefrei vorlesen
// @namespace    https://www.rbb24.de/
// @version      2.0
// @description  Wettervorhersage finden, anspringen und vorlesen
// @match        https://www.rbb24.de/wetter/*
// @grant        none
// @run-at       document-idle
// ==/UserScript==

(() => {
    'use strict';

    let forecast = null;
    let speech = null;

    // ----------------------------------------
    // Hilfsfunktionen
    // ----------------------------------------

    function clean(el) {
        return (el.innerText || el.textContent || '')
            .replace(/\s+/g, ' ')
            .trim();
    }

    // Wochentage
    const days = {
        Mo: 'Montag',
        Di: 'Dienstag',
        Mi: 'Mittwoch',
        Do: 'Donnerstag',
        Fr: 'Freitag',
        Sa: 'Samstag',
        So: 'Sonntag'
    };

    // Ordinalzahlen für Datumsangaben
    const ordinal = [
        '', 'erster', 'zweiter', 'dritter', 'vierter',
        'fünfter', 'sechster', 'siebter', 'achter',
        'neunter', 'zehnter', 'elfter', 'zwölfter',
        'dreizehnter', 'vierzehnter', 'fünfzehnter',
        'sechzehnter', 'siebzehnter', 'achtzehnter',
        'neunzehnter', 'zwanzigster',
        'einundzwanzigster', 'zweiundzwanzigster',
        'dreiundzwanzigster', 'vierundzwanzigster',
        'fünfundzwanzigster', 'sechsundzwanzigster',
        'siebenundzwanzigster', 'achtundzwanzigster',
        'neunundzwanzigster', 'dreißigster',
        'einunddreißigster'
    ];

    const months = [
        '', 'Januar', 'Februar', 'März', 'April',
        'Mai', 'Juni', 'Juli', 'August',
        'September', 'Oktober', 'November', 'Dezember'
    ];

    // ----------------------------------------
    // Vorhersagebereich finden
    // ----------------------------------------

    function findForecast() {
        const elements = [
            ...document.querySelectorAll('h1,h2,h3,h4,div,span,p')
        ];

        const today = elements.find(el =>
            clean(el) === 'Heute' &&
            el.children.length < 3
        );

        if (!today) return null;

        let el = today;

        for (let i = 0; i < 9 && el.parentElement; i++) {
            el = el.parentElement;

            const text = clean(el);

            const dayCount = (
                text.match(
                    /\b(Heute|Morgen|Mo|Di|Mi|Do|Fr|Sa|So)\b/g
                ) || []
            ).length;

            if (
                dayCount >= 3 &&
                /°\s*C/i.test(text) &&
                text.length < 12000
            ) {
                return el;
            }
        }

        return null;
    }

    // ----------------------------------------
    // Bereich barrierefrei auszeichnen
    // ----------------------------------------

    function prepare() {
        forecast = findForecast();

        if (!forecast) return false;

        forecast.setAttribute('role', 'region');

        forecast.setAttribute(
            'aria-label',
            'Wettervorhersage: Heute und die nächsten Tage'
        );

        forecast.setAttribute('tabindex', '-1');
        forecast.id = 'rbb-wetter-vorhersage';

        return true;
    }

    // ----------------------------------------
    // Wettertexte inklusive Bild-Alt-Text
    // ----------------------------------------

    function getSpeechText(element) {
        const clone = element.cloneNode(true);

        clone.querySelectorAll('img').forEach(img => {
            const description =
                img.getAttribute('alt') ||
                img.getAttribute('aria-label') ||
                img.getAttribute('title') ||
                '';

            img.replaceWith(
                document.createTextNode(
                    description ? ' ' + description + ' ' : ' '
                )
            );
        });

        return clean(clone);
    }

    // ----------------------------------------
    // Datums- und Wochentagsumwandlung
    // ----------------------------------------

    function prepareSpeechText(text) {

        // Wochentagskürzel ausschreiben
        text = text.replace(
            /\b(Mo|Di|Mi|Do|Fr|Sa|So)\b/g,
            match => days[match]
        );

        // Datumsangaben umwandeln
        text = text.replace(
            /\b(\d{1,2})[.\/](\d{1,2})\.?\b/g,
            (match, day, month) => {
                const d = Number(day);
                const m = Number(month);

                if (
                    d < 1 || d > 31 ||
                    m < 1 || m > 12
                ) {
                    return match;
                }

                return ordinal[d] + ' ' + months[m];
            }
        );

        return text;
    }

    // ----------------------------------------
    // Vorlesen mit Pausen vor Wochentagen
    // ----------------------------------------

    function speakForecast(element) {
        window.speechSynthesis.cancel();

        const text = prepareSpeechText(
            getSpeechText(element)
        );

        const parts = text.split(
            /\b(Montag|Dienstag|Mittwoch|Donnerstag|Freitag|Samstag|Sonntag)\b/g
        );

        let index = 0;
        let cancelled = false;

        function speakNext() {
            if (cancelled || index >= parts.length) return;

            const part = parts[index];

            if (!part.trim()) {
                index++;
                speakNext();
                return;
            }

            const isWeekday =
                /^(Montag|Dienstag|Mittwoch|Donnerstag|Freitag|Samstag|Sonntag)$/
                .test(part);

            if (isWeekday && index > 0) {
                setTimeout(speakCurrent, 800);
            } else {
                speakCurrent();
            }
        }

        function speakCurrent() {
            if (cancelled || index >= parts.length) return;

            const utterance = new SpeechSynthesisUtterance(
                parts[index]
            );

            utterance.lang = 'de-DE';
            utterance.rate = 1.0;
            utterance.pitch = 1.0;

            utterance.onend = () => {
                if (cancelled) return;

                index++;
                speakNext();
            };

            speech = utterance;
            window.speechSynthesis.speak(utterance);
        }

        // Abbruchstatus für Escape
        speech = {
            cancel: () => {
                cancelled = true;
            }
        };

        speakNext();
    }

    // ----------------------------------------
    // Direkt zur Vorhersage springen
    // ----------------------------------------

    function jump() {
        if (!forecast || !document.contains(forecast)) {
            prepare();
        }

        if (!forecast) {
            alert('Die Wettervorhersage wurde nicht gefunden.');
            return;
        }

        window.speechSynthesis.cancel();

        forecast.scrollIntoView({
            behavior: 'smooth',
            block: 'start'
        });

        forecast.focus({
            preventScroll: true
        });

        speakForecast(forecast);
    }

    // ----------------------------------------
    // Tastatursteuerung
    // ----------------------------------------

    document.addEventListener('keydown', event => {

        // Alt + Shift + W
        if (
            event.altKey &&
            event.shiftKey &&
            event.key.toLowerCase() === 'w'
        ) {
            event.preventDefault();
            jump();
        }

        // Escape: Vorlesen abbrechen
        if (event.key === 'Escape') {
            window.speechSynthesis.cancel();

            if (speech && speech.cancel) {
                speech.cancel();
            }
        }
    });

    // ----------------------------------------
    // Sichtbarer Sprungknopf
    // ----------------------------------------

    function addSkipLink() {
        if (document.getElementById('rbb-weather-skip')) {
            return;
        }

        const button = document.createElement('button');

        button.id = 'rbb-weather-skip';
        button.type = 'button';
        button.textContent = 'Direkt zur Wettervorhersage';

        Object.assign(button.style, {
            position: 'fixed',
            top: '8px',
            left: '8px',
            zIndex: '999999',
            padding: '12px 18px',
            background: '#fff',
            color: '#000',
            border: '3px solid #005bbb',
            fontSize: '18px',
            cursor: 'pointer'
        });

        button.addEventListener('click', jump);

        document.body.appendChild(button);
    }

    // ----------------------------------------
    // Verzögertes Laden der Wetterdaten
    // ----------------------------------------

    let attempts = 0;

    const timer = setInterval(() => {
        attempts++;

        if (prepare() || attempts >= 20) {
            clearInterval(timer);
        }
    }, 500);

    addSkipLink();

})();
