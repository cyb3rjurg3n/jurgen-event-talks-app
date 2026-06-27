import re
import time
import requests
import xml.etree.ElementTree as ET
from html import unescape
from flask import Flask, jsonify, render_template, request

app = Flask(__name__)

# In-memory cache for the release notes
# Cache structure: {"data": [...], "timestamp": float}
CACHE_TIMEOUT_SECONDS = 300  # 5 minutes
cache = {"data": None, "timestamp": 0}

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

def parse_feed(xml_text):
    try:
        root = ET.fromstring(xml_text)
    except Exception as e:
        print(f"Error parsing XML: {e}")
        return []

    # Atom namespace
    ns = {'atom': 'http://www.w3.org/2005/Atom'}
    entries = []

    # Find all entry tags
    for entry_idx, entry in enumerate(root.findall('atom:entry', ns)):
        title_el = entry.find('atom:title', ns)
        date_str = title_el.text.strip() if title_el is not None else ""

        updated_el = entry.find('atom:updated', ns)
        raw_date = updated_el.text.strip() if updated_el is not None else ""

        link_el = entry.find('atom:link[@rel="alternate"]', ns)
        if link_el is None:
            link_el = entry.find('atom:link', ns)
        link_href = link_el.attrib.get('href', '') if link_el is not None else ""

        content_el = entry.find('atom:content', ns)
        content_html = content_el.text if content_el is not None else ""

        if not content_html:
            continue

        # Split content_html by <h3> tags to extract individual updates
        parts = re.split(r'(<h3>.*?</h3>)', content_html)
        
        current_type = "Update"
        current_html_parts = []
        
        def create_update_item(u_type, u_html_list, sub_idx):
            u_html = "".join(u_html_list).strip()
            if not u_html:
                return None
            
            # Clean HTML to create a concise text content for search and tweeting
            # Replace common HTML tags with spacing
            cleaned = u_html
            cleaned = re.sub(r'<h[1-6][^>]*>.*?</h[1-6]>', ' ', cleaned) # remove any nested headers
            cleaned = re.sub(r'<[^>]+>', ' ', cleaned) # remove all HTML tags
            cleaned = unescape(cleaned)
            cleaned = re.sub(r'\s+', ' ', cleaned).strip()
            
            # Truncate content for index identification
            unique_id = f"bq-{raw_date.split('T')[0]}-{u_type.lower()}-{sub_idx}"
            
            return {
                "id": unique_id,
                "date": date_str,
                "raw_date": raw_date,
                "type": u_type,
                "content_html": u_html,
                "content_text": cleaned,
                "link": link_href
            }

        entry_updates = []
        sub_idx = 0
        for part in parts:
            if not part:
                continue
            h3_match = re.match(r'<h3>(.*?)</h3>', part, re.IGNORECASE)
            if h3_match:
                if current_html_parts:
                    item = create_update_item(current_type, current_html_parts, sub_idx)
                    if item:
                        entry_updates.append(item)
                        sub_idx += 1
                    current_html_parts = []
                current_type = h3_match.group(1).strip()
            else:
                current_html_parts.append(part)
                
        # Flush the final update in entry
        if current_html_parts:
            item = create_update_item(current_type, current_html_parts, sub_idx)
            if item:
                entry_updates.append(item)

        # If no h3 tags were found, treat whole content as "Update"
        if not entry_updates and content_html.strip():
            item = create_update_item("Update", [content_html], 0)
            if item:
                entry_updates.append(item)

        entries.extend(entry_updates)

    return entries

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/notes')
def get_notes():
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    current_time = time.time()
    
    # Return from cache if it is still fresh and not force-refreshed
    if not force_refresh and cache["data"] is not None and (current_time - cache["timestamp"] < CACHE_TIMEOUT_SECONDS):
        return jsonify({
            "status": "success",
            "source": "cache",
            "timestamp": cache["timestamp"],
            "data": cache["data"]
        })
        
    # Fetch live feed
    try:
        headers = {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
        }
        response = requests.get(FEED_URL, headers=headers, timeout=15)
        response.raise_for_status()
        
        parsed_notes = parse_feed(response.text)
        
        # Save to cache
        cache["data"] = parsed_notes
        cache["timestamp"] = current_time
        
        return jsonify({
            "status": "success",
            "source": "network",
            "timestamp": current_time,
            "data": parsed_notes
        })
    except Exception as e:
        # If network call fails but we have cached data (even if expired), fallback to cache
        if cache["data"] is not None:
            return jsonify({
                "status": "partial_success",
                "source": "expired_cache_fallback",
                "error": str(e),
                "timestamp": cache["timestamp"],
                "data": cache["data"]
            })
        return jsonify({
            "status": "error",
            "error": f"Failed to fetch release notes: {str(e)}",
            "data": []
        }), 500

if __name__ == '__main__':
    app.run(host='0.0.0.0', port=5000, debug=True)
