# BigQuery Release Notes Explorer & Tweeter

A sleek, responsive, and modern web application built using Python Flask, vanilla HTML, CSS, and JavaScript. The application fetches, parses, and formats the Google BigQuery Release Notes feed, allowing users to filter, search, and instantly draft and share tweets about specific updates.

## Features

- **Automated RSS/Atom Ingestion**: Fetches and parses the live BigQuery Release Notes feed (`https://docs.cloud.google.com/feeds/bigquery-release-notes.xml`).
- **Granular Update Extraction**: Instead of displaying entire days as single entries, the app parses nested updates (e.g., separating multiple `Feature` and `Change` blocks within the same date) for precise reading and sharing.
- **Rich Dark Theme & Glassmorphism Aesthetics**: Modern dark mode UI with interactive glowing backgrounds, clean spacing, custom typography, smooth transitions, and hover-triggered micro-animations.
- **Smart Cache Management**: Caches feed responses in-memory for 5 minutes to limit redundant network calls. Features a Manual Refresh button with a dynamic animated spinner to fetch live feed updates on demand.
- **Search & Filters**:
  - Live search bar that queries type, date, and text content.
  - Category tags (All, Features, Changes, Deprecations, Others) to drill down into specific updates.
  - Interactive dashboard analytics bar displaying counts for each category.
- **X (Twitter) Composer Integration**:
  - Clicking "Tweet Update" opens a mock X/Twitter dialog matching standard branding.
  - Pre-drafts a tweet containing the type, date, a concise summary of the release note, a direct URL link to the official docs, and hashtags (`#BigQuery #GoogleCloud`).
  - **Twitter-Accurate Character Counter**: Replaces URLs in the draft with a fixed budget (23 characters, matching Twitter's `t.co` shortener algorithm) to prevent the draft from exceeding the 280-character limit.
  - Features an animated character progress indicator bar that changes from blue to amber and red as limits are reached.
  - Quick buttons to "Copy Text" to clipboard or click "Tweet / Post" to open the Twitter Web Intent in a new tab.
- **Loading Skeletons & Toasts**: High-fidelity skeleton cards are rendered during network fetches. Toast messages provide elegant, non-intrusive feedback for actions like copies, updates, and network errors.

## Directory Structure

```text
/home/jurgen/agy-cli-projects/
├── app.py                  # Flask Application, feed fetching, XML parsing, API endpoints
├── README.md               # Project documentation
├── requirements.txt        # Python dependency list
├── venv/                   # Python Virtual Environment
├── templates/
│   └── index.html          # Plain HTML5 view, including Font Awesome & Google Fonts
└── static/
    ├── css/
    │   └── style.css       # Premium CSS stylesheet (variables, layouts, animations)
    └── js/
        └── main.js         # Frontend controller (fetches API, search/filter, tweet composer)
```

## Running the Application

### 1. Prerequisites
Make sure Python 3 is installed on your Linux machine.

### 2. Install Dependencies
Dependencies are installed within a virtual environment. If not already done, initialize it and run:
```bash
python3 -m venv venv
./venv/bin/pip install flask requests
```

### 3. Run the Flask Server
Run the application server using:
```bash
./venv/bin/python3 app.py
```
By default, the server runs on `http://localhost:5000` with debugger enabled.

### 4. Open in Browser
Navigate to [http://localhost:5000](http://localhost:5000) in your web browser.
