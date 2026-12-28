import { installDateClickHandler, linkifyDates } from "./date_detection";

interface EmailDetails {
    subject: string;
    date: Date | string | number;
    senderTimezone: number | null;
}

async function enableDetection(languages?: string[]): Promise<() => void> {
    const emailDetails = await browser.runtime.sendMessage<EmailDetails>({
        command: "getEmailDetails",
    });
    const referenceDate = new Date(emailDetails.date);
    const body = document.body;
    const removeLinks = linkifyDates(
        body,
        Number.isNaN(referenceDate.getTime()) ? new Date() : referenceDate,
        emailDetails.senderTimezone,
        languages,
    );

    const listener = installDateClickHandler(body, emailDetails, (message) =>
        browser.runtime.sendMessage(message)
    );
    return () => {
        body.removeEventListener("click", listener, true);
        removeLinks();
    };
}

function reportError(error: unknown): void {
    console.error("[date-detector] Could not process email dates", error);
}

function initializeMessage(): void {
    let disableDetection: (() => void) | undefined;
    let languages: string[] | undefined;

    async function setEnabled(enabled: boolean): Promise<void> {
        if (enabled) {
            disableDetection = await enableDetection(languages);
        } else {
            disableDetection?.();
            disableDetection = undefined;
        }
        await browser.runtime.sendMessage({ command: "dateDetectionState", enabled });
    }

    // Serialize clicks with the initial lookup, even if the message is still loading.
    let pending = browser.storage.local.get(["dateDetectionLanguages", "dateDetectionEnabledByDefault"])
        .then((settings) => {
            const stored = settings.dateDetectionLanguages;
            languages = Array.isArray(stored)
                ? stored.filter((language): language is string => typeof language === "string")
                : undefined;
            return setEnabled(settings.dateDetectionEnabledByDefault !== false);
        }).catch(reportError);

    browser.runtime.onMessage.addListener((message) => {
        if (typeof message === "object" && message !== null &&
            "command" in message && message.command === "toggleDateDetection") {
            pending = pending.then(() => setEnabled(!disableDetection)).catch(reportError);
            return pending;
        }
        return undefined;
    });
}

// Startup injection can overlap with the registered message display script.
const view = window as Window & { dateDetectorInstalled?: boolean };
if (!view.dateDetectorInstalled) {
    view.dateDetectorInstalled = true;
    initializeMessage();
}
