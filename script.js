
const API_URL = "https://science.nasa.gov/wp-json/wp/v2/apod-basic";
const STORAGE_KEY = "searches";
const MIN_DATE = "1995-06-16";

const searchForm = document.getElementById("search-form");
const searchInput = document.getElementById("search-input");
const imageContainer = document.getElementById("current-image-container");
const searchHistory = document.getElementById("search-history");
const emptyHistory = document.getElementById("empty-history");
const searchMessage = document.getElementById("search-message");

let activeDate = "";
let requestId = 0;
let controller;


function getToday() {
    const now = new Date();

    return `${now.getFullYear()}-${String(
        now.getMonth() + 1
    ).padStart(2, "0")}-${String(
        now.getDate()
    ).padStart(2, "0")}`;
}


function validDate(date) {
    if (
        typeof date !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(date)
    ) {
        return false;
    }

    const parsed = new Date(`${date}T00:00:00Z`);

    return (
        !Number.isNaN(parsed.getTime()) &&
        parsed.toISOString().slice(0, 10) === date &&
        date >= MIN_DATE &&
        date <= getToday()
    );
}


function showMessage(message = "") {
    if (searchMessage) {
        searchMessage.textContent = message;
        searchMessage.hidden = !message;
    } else if (message) {
        console.warn(message);
    }
}


function readSearches() {
    try {
        const saved = JSON.parse(
            localStorage.getItem(STORAGE_KEY) || "[]"
        );

        if (!Array.isArray(saved)) {
            return [];
        }

        return saved
            .map(item => ({
                date: typeof item === "string"
                    ? item
                    : item?.date
            }))
            .filter(item => validDate(item.date));

    } catch {
        return [];
    }
}


function saveSearch(date = searchInput.value) {
    if (!validDate(date)) {
        return false;
    }

    const searches = readSearches();

   
    if (!searches.some(item => item.date === date)) {
        searches.push({ date });
    }

    try {
        localStorage.setItem(
            STORAGE_KEY,
            JSON.stringify(searches)
        );

        return true;

    } catch {
        showMessage("Unable to save search history.");
        return false;
    }
}


function addSearchToHistory() {
    const searches = readSearches();

    searchHistory.replaceChildren();

    if (emptyHistory) {
        emptyHistory.hidden = searches.length !== 0;
    }

    searches.forEach(({ date }) => {
        const li = document.createElement("li");
        const button = document.createElement("button");

        button.type = "button";
        button.className = "history-link";
        button.textContent = date;

        if (date === activeDate) {
            button.setAttribute("aria-current", "true");
        }

      
        button.addEventListener("click", () => {
            searchInput.value = date;

            getImageOfTheDay(date, false);

            imageContainer.scrollIntoView({
                behavior: "smooth",
                block: "start"
            });
        });

        li.appendChild(button);
        searchHistory.appendChild(li);
    });
}


function safeUrl(value) {
    try {
        const url = new URL(value);

        return ["http:", "https:"].includes(url.protocol)
            ? url.href
            : "";

    } catch {
        return "";
    }
}

function renderImage(data, date, isToday) {
    const heading = document.createElement("h1");

    heading.textContent = isToday
        ? "NASA Picture of the Day"
        : `Picture On ${date}`;

    imageContainer.replaceChildren(heading);

    const url = safeUrl(data.url);
    const hdurl = safeUrl(data.hdurl);

    const mediaDoc = new DOMParser().parseFromString(
        data.basic_html || "",
        "text/html"
    );

    const articleUrl =
        safeUrl(data.permalink) ||
        (url.includes("/image-article/") ? url : "");

    const title =
        data.title || "Astronomy Picture of the Day";

  
    if (data.media_type === "image") {
        const embeddedImage = Array.from(
            mediaDoc.querySelectorAll("img[src]")
        )
            .map(img => safeUrl(img.getAttribute("src")))
            .find(src => src && !/nasa-logo/i.test(src));

        const source =
            (hdurl && !/nasa-logo/i.test(hdurl)
                ? hdurl
                : "") ||
            embeddedImage ||
            (url !== articleUrl ? url : "");

        if (source) {
            const img = document.createElement("img");

            img.src = source;
            img.alt = data.alt || title;
            img.style.maxWidth = "100%";

            img.addEventListener("error", () => {
                if (hdurl && img.src !== hdurl) {
                    img.src = hdurl;
                } else {
                    const message =
                        document.createElement("p");

                    message.textContent =
                        "The image could not be loaded. Please try again.";

                    img.replaceWith(message);
                }
            });

            imageContainer.appendChild(img);

        } else {
            const message = document.createElement("p");

            message.textContent =
                "No image is available for this date.";

            imageContainer.appendChild(message);
        }

   
    } else if (
        ["video", "iframe"].includes(data.media_type)
    ) {
        const mp4 = safeUrl(
            mediaDoc.querySelector(
                "video source[src], video[src]"
            )?.getAttribute("src")
        );

        const embedded = safeUrl(
            mediaDoc.querySelector(
                "iframe[src]"
            )?.getAttribute("src")
        );

        const mediaUrl =
            mp4 ||
            embedded ||
            (url !== articleUrl ? url : "");

        if (
            mp4 ||
            /\.mp4(?:[?#]|$)/i.test(mediaUrl)
        ) {
            const video = document.createElement("video");

            video.src = mediaUrl;
            video.controls = true;
            video.style.maxWidth = "100%";

            imageContainer.appendChild(video);

        } else if (mediaUrl) {
            const iframe = document.createElement("iframe");

            iframe.src = mediaUrl;
            iframe.title = title;
            iframe.width = "100%";
            iframe.height = "450";
            iframe.allowFullscreen = true;

            imageContainer.appendChild(iframe);
        }

        const link = document.createElement("a");

        link.href =
            mediaUrl ||
            articleUrl ||
            url ||
            "https://science.nasa.gov/";

        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = "Open video in a new tab";

        imageContainer.appendChild(link);

    } else if (url) {
        const link = document.createElement("a");

        link.href = url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = "View this entry on NASA";

        imageContainer.appendChild(link);
    }

  
    const name = document.createElement("h3");
    name.textContent = title;

    const explanation = document.createElement("p");

    explanation.textContent = new DOMParser()
        .parseFromString(
            data.explanation || "No explanation available.",
            "text/html"
        ).body.textContent;

    imageContainer.append(name, explanation);

  
    if (data.source) {
        const source = document.createElement("p");

        source.className = "credit";
        source.textContent = `Data source: ${data.source}`;

        imageContainer.appendChild(source);
    }

   
    if (data.copyright || data.credit) {
        const credit = document.createElement("p");

        credit.className = "credit";
        credit.textContent =
            `Credit: ${data.copyright || data.credit}`;

        imageContainer.appendChild(credit);
    }
}


async function fetchApod(date, signal) {
    const params = new URLSearchParams({ date });

    const code = date.slice(2).replace(/-/g, "");

    const sources = [
        {
            url: `${API_URL}/${code}`,
            name: "NASA Official API"
        },
        {
            url: `https://apod.ellanan.com/api?${params}`,
            name: "Third-party APOD API"
        }
    ];

    const errors = [];

    for (const source of sources) {
        if (signal.aborted) {
            throw new DOMException(
                "Cancelled",
                "AbortError"
            );
        }

        const attempt = new AbortController();

        const cancel = () => attempt.abort();

        signal.addEventListener("abort", cancel, {
            once: true
        });

       
        const timer = setTimeout(cancel, 8000);

        try {
            const response = await fetch(source.url, {
                signal: attempt.signal
            });

            if (!response.ok) {
                throw new Error(`HTTP ${response.status}`);
            }

            const payload = await response.json();

            const data = Array.isArray(payload)
                ? payload.find(item => item?.date === date)
                : payload;

            if (
                !data ||
                data.date !== date ||
                !data.title ||
                !data.media_type
            ) {
                throw new Error("No matching entry");
            }

            return {
                ...data,
                source: source.name
            };

        } catch (error) {
            if (signal.aborted) {
                throw new DOMException(
                    "Cancelled",
                    "AbortError"
                );
            }

            errors.push(
                `${source.name}: ${
                    attempt.signal.aborted
                        ? "Connection timed out"
                        : error.message
                }`
            );

            console.warn(
                `${source.name} failed. Trying next API.`
            );

        } finally {
            clearTimeout(timer);

            signal.removeEventListener("abort", cancel);
        }
    }

    throw new Error(
        `Both APOD services failed (${errors.join("; ")}).`
    );
}


async function fetchAndDisplay(
    date,
    isToday = false,
    remember = false
) {
    if (!validDate(date)) {
        showMessage(
            `Choose a date from ${MIN_DATE} to ${getToday()}.`
        );

        return;
    }

    const id = ++requestId;

  
    controller?.abort();
    controller = new AbortController();

    const signal = controller.signal;

    showMessage();

    imageContainer.setAttribute("aria-busy", "true");

    const heading = document.createElement("h1");

    heading.textContent = isToday
        ? "NASA Picture of the Day"
        : `Picture On ${date}`;

    const loading = document.createElement("p");

    loading.textContent = "Loading picture...";

    imageContainer.replaceChildren(heading, loading);

    try {
        const data = await fetchApod(date, signal);

        if (id !== requestId) {
            return;
        }

        renderImage(data, date, isToday);

        activeDate = date;

      
        if (remember) {
            saveSearch(date);
        }

        addSearchToHistory();

    } catch (error) {
        if (
            id !== requestId ||
            error.name === "AbortError"
        ) {
            return;
        }

        loading.textContent =
            `Unable to load the picture. ${error.message} ` +
            "Please check your connection or choose another date.";

        activeDate = "";

        addSearchToHistory();

    } finally {
        if (id === requestId) {
            imageContainer.setAttribute(
                "aria-busy",
                "false"
            );
        }
    }
}


async function getCurrentImageOfTheDay() {
    return fetchAndDisplay(
        getToday(),
        true,
        false
    );
}


async function getImageOfTheDay(
    date = searchInput.value,
    remember = true
) {
    return fetchAndDisplay(
        date,
        false,
        remember
    );
}


searchForm.addEventListener("submit", event => {
    event.preventDefault();

    getImageOfTheDay();
});


searchInput.min = MIN_DATE;
searchInput.max = getToday();


addSearchToHistory();


getCurrentImageOfTheDay();
