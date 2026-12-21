#!/usr/bin/env python3
"""Generate the hockey drill library from drills.json."""

from __future__ import annotations

import datetime as dt
import hashlib
import html
import json
import re
import shutil
import struct
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / "public"
SLUG_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
ADDED_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
REQUIRED_MEDIA = ("png", "excalidraw")
LINK_RE = re.compile(r"(?:href|src|poster)=\"([^\"]+)\"|\[[^\]]*\]\(([^)\s]+)\)")
MP4_NAME_RE = re.compile(r"[\w.-]+\.mp4", re.IGNORECASE)
CLIP_FILE_RE = re.compile(r"[\w.-]+\.mp4")
CLIP_POSTER_RE = re.compile(r"[\w.-]+\.(?:jpg|jpeg|png)")
YOUTUBE_ID_RE = re.compile(r"^[A-Za-z0-9_-]{11}$")
VIEWBOX_RE = re.compile(r"<svg\b[^>]*\bviewBox=\"([^\"]+)\"")
FONT_FILES = ("Virgil.woff2", "Virgil-OFL.txt")
SERIES_NOTES = {
    "Low-to-high": (
        "Same entry for every low-to-high drill: carry in, drive to the dot, "
        "curl toward the boards, and pass up the wall. Only the finish changes."
    ),
    "Zone Exit": (
        "Don't jam it up the strong-side wall. Go behind the net, then either "
        "skate the weak side or reverse it to your partner."
    ),
}


def esc(value: str) -> str:
    return html.escape(value, quote=True)


URL_RE = re.compile(r"https://[^\s<>\"']+")


def linkify(value: str) -> str:
    """Escape text, then turn a bare https URL into a link.

    Used for coaching points and steps so a drill can credit its source.
    """
    pieces = []
    last = 0
    for match in URL_RE.finditer(value):
        pieces.append(esc(value[last : match.start()]))
        raw = match.group(0)
        url = raw.rstrip(".,);")
        pieces.append(f'<a href="{esc(url)}" rel="noopener">{esc(url)}</a>')
        pieces.append(esc(raw[len(url) :]))
        last = match.end()
    pieces.append(esc(value[last:]))
    return "".join(pieces)


def valid_added(value: object) -> bool:
    if not isinstance(value, str) or not ADDED_RE.match(value):
        return False
    try:
        dt.date.fromisoformat(value)
    except ValueError:
        return False
    return True


def media_name(slug: str, ext: str) -> str:
    return f"{slug}.{ext}"


def media_rel(slug: str, ext: str) -> str:
    return f"media/{slug}/{media_name(slug, ext)}"


def media_path(slug: str, ext: str) -> Path:
    return ROOT / "media" / slug / media_name(slug, ext)


def anim_name(slug: str) -> str:
    return f"{slug}-anim.html"


def anim_rel(slug: str) -> str:
    return f"media/{slug}/{anim_name(slug)}"


def anim_path(slug: str) -> Path:
    return ROOT / "media" / slug / anim_name(slug)


def game_anim_name(slug: str) -> str:
    return f"{slug}-game-anim.html"


def game_anim_rel(slug: str) -> str:
    return f"media/{slug}/{game_anim_name(slug)}"


def game_anim_path(slug: str) -> Path:
    return ROOT / "media" / slug / game_anim_name(slug)


def game_media_rel(slug: str, ext: str) -> str:
    return f"media/{slug}/{slug}-game.{ext}"


def css_num(value: float) -> str:
    return f"{value:.4f}".rstrip("0").rstrip(".")


def load() -> dict:
    path = ROOT / "drills.json"
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as error:
        raise SystemExit(f"drills.json is not valid JSON: {error}") from error
    validate(data)
    return data


def validate(data: dict) -> None:
    tags = data.get("tags")
    drills = data.get("drills")
    if not isinstance(tags, list) or not tags:
        raise SystemExit("drills.json needs a non-empty tags array")
    if not isinstance(drills, list) or not drills:
        raise SystemExit("drills.json needs a non-empty drills array")

    tag_ids = []
    for tag in tags:
        tag_id = tag.get("id")
        label = tag.get("label")
        if not isinstance(tag_id, str) or not SLUG_RE.match(tag_id):
            raise SystemExit(f"Invalid tag id: {tag_id!r}")
        if not isinstance(label, str) or not label.strip():
            raise SystemExit(f"Tag {tag_id} needs a label")
        tag_ids.append(tag_id)
    if len(tag_ids) != len(set(tag_ids)):
        raise SystemExit("Tag ids must be unique")

    slugs = []
    for drill in drills:
        slug = drill.get("slug")
        if not isinstance(slug, str) or not SLUG_RE.match(slug):
            raise SystemExit(f"Invalid slug: {slug!r}")
        slugs.append(slug)
        if not valid_added(drill.get("added")):
            raise SystemExit(
                f"{slug} needs added as an ISO date (YYYY-MM-DD). "
                "Set today's date, or run python3 scripts/backfill_added_dates.py"
            )
        for key in ("title", "subtitle", "blurb", "diagramAlt"):
            if not isinstance(drill.get(key), str) or not drill[key].strip():
                raise SystemExit(f"{slug} is missing {key}")
        drill_tags = drill.get("tags")
        if not isinstance(drill_tags, list) or not drill_tags:
            raise SystemExit(f"{slug} needs tags")
        unknown = [tag for tag in drill_tags if tag not in tag_ids]
        if unknown:
            raise SystemExit(f"{slug} has unknown tags: {', '.join(unknown)}")
        for key in ("coachingPoints", "steps"):
            values = drill.get(key)
            if not isinstance(values, list) or not values or not all(isinstance(item, str) and item.strip() for item in values):
                raise SystemExit(f"{slug} needs non-empty {key}")
        url = drill.get("excalidrawUrl", None)
        if url is not None and (not isinstance(url, str) or not url.startswith("https://excalidraw.com/")):
            raise SystemExit(f"{slug} excalidrawUrl must be an excalidraw.com link or null")
        for ext in REQUIRED_MEDIA:
            path = media_path(slug, ext)
            if not path.is_file():
                raise SystemExit(f"Missing media file: {path.relative_to(ROOT)}")
        anim = anim_path(slug)
        if not anim.is_file():
            raise SystemExit(f"Missing media file: {anim.relative_to(ROOT)}")
        anim_size(anim)
        validate_clip(drill)
    for name in FONT_FILES:
        font = ROOT / "media" / "fonts" / name
        if not font.is_file():
            raise SystemExit(f"Missing media file: {font.relative_to(ROOT)}")
    if len(slugs) != len(set(slugs)):
        raise SystemExit("Drill slugs must be unique")
    known = set(slugs)
    for drill in drills:
        related = drill.get("related", [])
        if not isinstance(related, list):
            raise SystemExit(f"{drill['slug']} related must be a list")
        for slug in related:
            if slug not in known or slug == drill["slug"]:
                raise SystemExit(f"{drill['slug']} has a bad related slug: {slug}")
    tactic_slugs = {drill["slug"] for drill in drills if "tactics" in drill.get("tags", [])}
    for drill in drills:
        builds = drill.get("builds_toward", [])
        if "builds_toward" in drill and not isinstance(builds, list):
            raise SystemExit(f"{drill['slug']} builds_toward must be a list")
        for slug in builds:
            if slug not in known or slug == drill["slug"] or slug not in tactic_slugs:
                raise SystemExit(f"{drill['slug']} has a bad builds_toward slug: {slug}")


def validate_clip(drill: dict) -> None:
    """A clip is a real vertical video, separate from the HTML drill animation."""
    clip = drill.get("clip")
    if clip is None:
        return
    slug = drill["slug"]
    if not isinstance(clip, dict):
        raise SystemExit(f"{slug} clip must be an object")
    file_name = clip.get("file")
    poster_name = clip.get("poster")
    if not isinstance(file_name, str) or not CLIP_FILE_RE.fullmatch(file_name):
        raise SystemExit(f"{slug} clip file must be an mp4 in the drill media folder")
    if not isinstance(poster_name, str) or not CLIP_POSTER_RE.fullmatch(poster_name):
        raise SystemExit(f"{slug} clip poster must be a jpg or png in the drill media folder")
    for name in (file_name, poster_name):
        path = ROOT / "media" / slug / name
        if not path.is_file() or path.stat().st_size <= 0:
            raise SystemExit(f"Missing media file: media/{slug}/{name}")
    image_size(ROOT / "media" / slug / poster_name)
    for key in ("heading", "caption"):
        if not isinstance(clip.get(key), str) or not clip[key].strip():
            raise SystemExit(f"{slug} clip needs {key}")
    source = clip.get("source")
    if source is not None:
        if not isinstance(source, str) or not source.startswith("https://"):
            raise SystemExit(f"{slug} clip source must be an https URL")
        label = clip.get("sourceLabel")
        if not isinstance(label, str) or not label.strip():
            raise SystemExit(f"{slug} clip needs sourceLabel")


def clip_mp4_names(drill: dict) -> set[str]:
    clip = drill.get("clip") or {}
    name = clip.get("file")
    if isinstance(name, str) and name.lower().endswith(".mp4"):
        return {name}
    return set()


def has_legacy_animation_media(text: str, allowed_mp4: set[str] | None = None) -> bool:
    """GIF and MP4 files are banned as drill animations.

    A drill may name one real clip. That clip's mp4, and a <video> that plays it,
    is allowed. Any other mp4, any gif, or a <video> with no clip file still fails.
    """
    allowed = allowed_mp4 or set()
    if ".gif" in text:
        return True
    found = set(MP4_NAME_RE.findall(text))
    if any(name not in allowed for name in found):
        return True
    if "<video" in text and not found:
        return True
    return False


def png_size(path: Path) -> tuple[int, int]:
    data = path.read_bytes()[:24]
    if data[:8] != b"\x89PNG\r\n\x1a\n":
        raise SystemExit(f"Not a PNG: {path}")
    return struct.unpack(">II", data[16:24])


def jpeg_size(path: Path) -> tuple[int, int]:
    data = path.read_bytes()
    if data[:2] != b"\xff\xd8":
        raise SystemExit(f"Not a JPEG: {path}")
    sof = {0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF}
    i = 2
    while i + 1 < len(data):
        if data[i] != 0xFF:
            raise SystemExit(f"Bad JPEG: {path}")
        while data[i] == 0xFF:
            i += 1
            if i >= len(data):
                raise SystemExit(f"Bad JPEG: {path}")
        marker = data[i]
        i += 1
        if marker in (0xD8, 0xD9) or marker == 0x01 or 0xD0 <= marker <= 0xD7:
            continue
        if i + 2 > len(data):
            break
        length = struct.unpack(">H", data[i : i + 2])[0]
        if marker in sof:
            if length < 7 or i + 7 > len(data):
                break
            height, width = struct.unpack(">HH", data[i + 3 : i + 7])
            if width <= 0 or height <= 0:
                raise SystemExit(f"Bad JPEG size: {path}")
            return width, height
        i += length
    raise SystemExit(f"JPEG is missing its size: {path}")


def image_size(path: Path) -> tuple[int, int]:
    suffix = path.suffix.lower()
    if suffix == ".png":
        return png_size(path)
    if suffix in {".jpg", ".jpeg"}:
        return jpeg_size(path)
    raise SystemExit(f"Unsupported image: {path}")


def anim_size(path: Path) -> tuple[float, float]:
    match = VIEWBOX_RE.search(path.read_text(encoding="utf-8"))
    if not match:
        raise SystemExit(f"{path.relative_to(ROOT)} is missing an SVG viewBox")
    parts = match.group(1).split()
    if len(parts) != 4:
        raise SystemExit(f"{path.relative_to(ROOT)} has a bad viewBox")
    try:
        width = float(parts[2])
        height = float(parts[3])
    except ValueError as error:
        raise SystemExit(f"{path.relative_to(ROOT)} has a bad viewBox") from error
    if width <= 0 or height <= 0:
        raise SystemExit(f"{path.relative_to(ROOT)} has a bad viewBox")
    return width, height


def tag_labels(data: dict) -> dict[str, str]:
    return {tag["id"]: tag["label"] for tag in data["tags"]}


SITE_ORIGIN = "https://hockey.derekbraid.com"


def building_blocks_map(drills: list) -> dict:
    blocks = {}
    for drill in drills:
        for tactic in drill.get("builds_toward") or []:
            blocks.setdefault(tactic, []).append(drill["slug"])
    return blocks


def thread_links_html(label: str, items: list) -> str:
    if not items:
        return ""
    links = ", ".join(f'<a href="{esc(href)}">{esc(title)}</a>' for href, title in items)
    return (
        f'      <p class="thread-links">'
        f'<span class="thread-label">{esc(label)}:</span> {links}</p>\n'
    )


def nested_extensions(drills: list) -> list:
    pairs = []
    for drill in drills:
        for tactic in drill.get("builds_toward") or []:
            pairs.append((drill["slug"], tactic))
    return pairs


def plan_button(slug: str, title: str) -> str:
    return (
        '<button class="btn plan-toggle" type="button" '
        f'data-plan-slug="{esc(slug)}" data-plan-title="{esc(title)}" aria-pressed="false">'
        "Add to plan</button>"
    )


# Vercel Web Analytics: cookieless page views, served from the same origin.
# Enabled per project in Vercel; the script is a no-op 404 on other hosts.
# Skipped in browsers marked hsd-exclude-stats (set by js/site.js once the
# site admin signs in there), so the admin's own visits are not counted.
ANALYTICS_SNIPPET = """  <script>
    window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };
    (function () {
      try { if (localStorage.getItem("hsd-exclude-stats") === "1") return; } catch (error) {}
      var s = document.createElement("script");
      s.defer = true;
      s.src = "/_vercel/insights/script.js";
      document.head.appendChild(s);
    })();
  </script>"""


def asset_version(rel: str) -> str:
    """Short content hash so phones never keep a stale copy after a deploy."""
    return hashlib.sha256((ROOT / rel).read_bytes()).hexdigest()[:10]


def page_shell(
    title: str,
    prefix: str,
    body: str,
    page: str = "other",
    drill: str = "",
    extra_head: str = "",
    extra_scripts: str = "",
) -> str:
    drill_attr = f' data-drill="{esc(drill)}"' if drill else ""
    posts_current = ' aria-current="page"' if page == "posts" else ""
    skating_current = ' aria-current="page"' if page == "skating" else ""
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light dark">
  <meta name="theme-color" content="#10243c" media="(prefers-color-scheme: light)">
  <meta name="theme-color" content="#0c141c" media="(prefers-color-scheme: dark)">
  <title>{esc(title)}</title>
  <link rel="icon" href="{prefix}favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="{prefix}css/styles.css?v={asset_version("css/styles.css")}">
{ANALYTICS_SNIPPET}
{extra_head}</head>
<body data-page="{page}"{drill_attr}>
  <a class="skip" href="#content">Skip to content</a>
  <header class="site-header">
    <div class="header-inner">
      <a class="brand" href="{prefix or "./"}">
        <span class="mark" aria-hidden="true"><span></span></span>
        <span class="brand-text">
          <span class="brand-kicker">Coaching library</span>
          <span class="brand-name">Hockey Skills &amp; Drills</span>
        </span>
      </a>
      <nav class="header-actions" aria-label="Site">
        <a class="posts-nav" href="{prefix}posts/"{posts_current}>Posts</a>
        <a class="skating-nav" href="{prefix}skating/"{skating_current}>Skating</a>
        <a class="plan-nav" href="{prefix}plan/">Practice plan <span data-plan-count>(0)</span></a>
        <div class="account-slot" data-account-slot hidden></div>
      </nav>
      <a class="lineups-nav" data-lineups-nav href="{prefix}account/?next=/lineups/&amp;for=lineups">Lineups</a>
    </div>
  </header>
{body}
  <footer class="site-footer">
    <div class="wrap">
      <p>Hockey Skills &amp; Drills</p>
      <p class="footer-links"><a href="{prefix}feedback/">Feedback</a> · <a href="{prefix}privacy/">Privacy</a> · <a href="{prefix}terms/">Terms</a></p>
    </div>
  </footer>
{extra_scripts}  <script src="{prefix}js/site.js?v={asset_version("js/site.js")}"></script>
</body>
</html>
"""


def tag_list(drill: dict, labels: dict[str, str]) -> str:
    items = "\n".join(
        f'          <li><span class="tag">{esc(labels[tag])}</span></li>'
        for tag in drill["tags"]
    )
    return f'<ul class="tag-row">\n{items}\n        </ul>'


def write_index(data: dict, labels: dict[str, str]) -> None:
    filters = ['        <button class="filter" type="button" data-filter="all" aria-pressed="true">All</button>']
    tags = list(data["tags"])
    pinned = [tag for tag in tags if tag["id"] == "tactics"]
    rest = [tag for tag in tags if tag["id"] != "tactics"]
    for tag in pinned + rest:
        filters.append(
            f'        <button class="filter" type="button" data-filter="{esc(tag["id"])}" aria-pressed="false">{esc(tag["label"])}</button>'
        )
    cards = []
    for drill in data["drills"]:
        slug = drill["slug"]
        series = ""
        if drill.get("series"):
            series = f'\n          <p class="series">{esc(drill["series"])}</p>'
        cards.append(
            f"""      <article class="card" data-tags="{' '.join(drill['tags'])}" data-added="{esc(drill['added'])}">
        <a class="card-link" href="drills/{slug}/">
          <span class="card-media">
            <img src="{media_rel(slug, 'png')}" alt="">
          </span>
          <div class="card-body">{series}
            <h2>{esc(drill['title'])}</h2>
            <p class="blurb">{esc(drill['blurb'])}</p>
            {tag_list(drill, labels)}
          </div>
        </a>
        <div class="card-actions">
          {plan_button(slug, drill['title'])}
        </div>
      </article>"""
        )
    count = len(data["drills"])
    body = f"""  <main id="content" class="wrap">
    <section class="hero">
      <p class="kicker">On-ice coaching</p>
      <h1>{esc(data['title'])}</h1>
      <p class="lede">Diagrams, animations, and bench-side steps. Each drill page plays a looping HTML animation. The PNG is the card thumbnail and the still diagram.</p>
    </section>
    <aside class="welcome" id="welcome" hidden>
      <div class="welcome-top">
        <h2>Start here</h2>
        <button type="button" class="welcome-close" data-welcome-dismiss aria-label="Dismiss">&times;</button>
      </div>
      <ol class="welcome-steps">
        <li><strong>Find a drill.</strong> Use the tags below to filter, then open a card to watch the animation and read the steps.</li>
        <li><strong>Build a practice plan.</strong> Add drills as you go, then <a href="plan/">open the plan</a> to set the order and times.</li>
        <li><strong>Open it on your phone at the rink.</strong> From the plan, share a link or show the QR code so you can open the practice page on your phone.</li>
        <li><strong>Set up your team.</strong> <a href="account/?next=/lineups/">Sign in, create your team and add players</a>, then build lineups.</li>
      </ol>
      <div class="welcome-actions">
        <button class="btn primary" type="button" data-welcome-dismiss>Got it</button>
        <a class="btn" href="feedback/">Request a drill or send feedback</a>
      </div>
    </aside>
    <script>
      (function () {{
        var el = document.getElementById("welcome");
        if (!el) return;
        try {{ if (localStorage.getItem("hsd-welcome-dismissed") === "1") return; }} catch (error) {{}}
        el.hidden = false;
      }})();
    </script>
    <div class="toolbar">
      <div class="toolbar-row">
        <p class="drill-count" id="drill-count">{count} drills</p>
        <div class="sort" role="group" aria-label="Sort drills">
          <button class="filter" type="button" data-sort="default" aria-pressed="true">Default</button>
          <button class="filter" type="button" data-sort="recent" aria-pressed="false">Most recent</button>
        </div>
      </div>
      <div class="filters" role="group" aria-label="Filter drills by tag">
{chr(10).join(filters)}
      </div>
    </div>
    <p class="skating-guide-banner">New to skating development? <a href="skating/">See the U9–U13 Skating Guide →</a></p>
    <p class="empty" id="empty-filter" hidden>No drills use that tag.</p>
    <div class="grid">
{chr(10).join(cards)}
    </div>
  </main>
"""
    text = page_shell(data["title"], "", body, page="home")
    (ROOT / "index.html").write_text(text, encoding="utf-8")


def download_links(drill: dict, prefix: str) -> str:
    slug = drill["slug"]
    items = [
        ("PNG diagram", "png", False),
        ("Excalidraw file", "excalidraw", False),
    ]
    parts = []
    for label, ext, primary in items:
        href = f"{prefix}{media_rel(slug, ext)}"
        class_attr = ' class="primary"' if primary else ""
        parts.append(
            f'        <li><a{class_attr} href="{href}" download="{media_name(slug, ext)}">{label}</a></li>'
        )
    url = drill.get("excalidrawUrl")
    if url:
        parts.append(
            f'        <li><a href="{esc(url)}" target="_blank" rel="noopener noreferrer">Edit in Excalidraw</a></li>'
        )
    return "\n".join(parts)


# Inlined on each page that shows a clip, so the shared stylesheet hash stays
# put and other pages are not rewritten when a clip is added.
CLIP_STYLE = """  <style>
    .clip-frame {
      margin: 0;
    }
    .clip-frame video {
      display: block;
      width: 100%;
      max-width: min(100%, 420px, calc(70vh * var(--clip-w) / var(--clip-h)));
      height: auto;
      max-height: 70vh;
      aspect-ratio: var(--clip-w) / var(--clip-h);
      margin-inline: auto;
      background: #0e1824;
      border-radius: 12px;
      object-fit: contain;
    }
    .clip-frame figcaption {
      margin: 0.7rem 0 0;
      color: var(--muted);
      font-size: 0.95rem;
      line-height: 1.45;
      text-align: center;
    }
  </style>
"""

# Inlined on a post that embeds YouTube, for the same reason as CLIP_STYLE:
# the shared stylesheet hash stays put, so other pages are not rewritten.
POST_VIDEO_STYLE = """  <style>
    .post-page > h3 {
      margin: 1.35rem 0 0.45rem;
      font-size: 1.05rem;
      line-height: 1.3;
    }
    .post-video {
      margin: 0.35rem 0 1.15rem;
    }
    .post-video-frame {
      position: relative;
      width: 100%;
      aspect-ratio: 16 / 9;
      background: #0e1824;
      border-radius: 12px;
      overflow: hidden;
    }
    .post-video-frame iframe {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      border: 0;
    }
    .post-video figcaption {
      margin: 0.55rem 0 0;
      font-size: 0.95rem;
      line-height: 1.45;
    }
  </style>
"""


def clip_section(drill: dict, prefix: str) -> str:
    clip = drill.get("clip")
    if not clip:
        return ""
    slug = drill["slug"]
    src = f"{prefix}media/{slug}/{clip['file']}"
    poster = f"{prefix}media/{slug}/{clip['poster']}"
    width, height = image_size(ROOT / "media" / slug / clip["poster"])
    caption = esc(clip["caption"])
    source = clip.get("source")
    if source:
        caption += (
            f' <a href="{esc(source)}" target="_blank" rel="noopener noreferrer">'
            f'{esc(clip["sourceLabel"])}</a>'
        )
    return f"""    <section class="panel" aria-labelledby="clip-heading">
      <h2 id="clip-heading">{esc(clip["heading"])}</h2>
      <figure class="clip-frame" style="--clip-w: {width}; --clip-h: {height}">
        <video src="{esc(src)}" width="{width}" height="{height}" controls playsinline preload="metadata" poster="{esc(poster)}"></video>
        <figcaption>{caption}</figcaption>
      </figure>
    </section>

"""


def clip_md(drill: dict) -> str:
    clip = drill.get("clip")
    if not clip:
        return ""
    slug = drill["slug"]
    paragraph = clip["caption"]
    if clip.get("source"):
        paragraph += f" [{clip['sourceLabel']}]({clip['source']})"
    video = f"[{clip['file']}](../media/{slug}/{clip['file']})"
    return f"\n\n## {clip['heading']}\n\n{paragraph}\n\n{video}"


def write_drill_html(
    drill: dict,
    by_slug: dict[str, dict],
    labels: dict[str, str],
    blocks_map: dict,
    prefix: str = "../../",
    parent: dict = None,
) -> None:
    slug = drill["slug"]
    png = ROOT / "media" / slug / media_name(slug, "png")
    width, height = png_size(png)
    points = "\n".join(f"        <li>{linkify(point)}</li>" for point in drill["coachingPoints"])
    steps = "\n".join(f"        <li>{linkify(step)}</li>" for step in drill["steps"])
    game_points_html = ""
    game_steps_html = ""
    if drill.get("tacticsViews"):
        game_points_html = "\n".join(
            f"        <li>{esc(point)}</li>" for point in drill["gameCoachingPoints"]
        )
        game_steps_html = "\n".join(f"        <li>{esc(step)}</li>" for step in drill["gameSteps"])
    series = ""
    note = SERIES_NOTES.get(drill.get("series") or "")
    if note:
        series = f'\n      <p class="series-note">{esc(note)}</p>'
    kicker = ""
    if drill.get("series"):
        kicker = f'\n      <p class="kicker">{esc(drill["series"])}</p>'
    related_html = ""
    if drill.get("related"):
        links = "\n".join(
            f'        <li><a href="{prefix}drills/{other}/">{esc(by_slug[other]["title"])}</a></li>'
            for other in drill["related"]
        )
        related_heading = "Same series" if drill.get("series") else "Related drills"
        related_html = f"""
    <section class="panel">
      <h2>{related_heading}</h2>
      <ul class="related">
{links}
      </ul>
    </section>"""
    edit_note = ""
    if not drill.get("excalidrawUrl"):
        edit_note = '\n      <p class="file-note">Open the Excalidraw file in Excalidraw to change the diagram.</p>'
    poster = f"{prefix}{media_rel(slug, 'png')}"
    anim_width, anim_height = anim_size(anim_path(slug))
    anim_w = css_num(anim_width)
    anim_h = css_num(anim_height)
    anim_src = f"{prefix}{anim_rel(slug)}"
    toggle = ""
    iframe_attrs = ""
    lede = f'<p class="lede">{esc(drill["subtitle"])}</p>'
    diagram_attrs = ""
    points_block = f"""    <section class="panel" aria-labelledby="points-heading">
      <h2 id="points-heading">Coaching points</h2>
      <ul class="points">
{points}
      </ul>
    </section>"""
    steps_block = f"""    <section class="panel" aria-labelledby="steps-heading">
      <h2 id="steps-heading">How it runs</h2>
      <ol class="steps">
{steps}
      </ol>
    </section>"""
    if drill.get("tacticsViews"):
        game_png = ROOT / "media" / slug / f"{slug}-game.png"
        game_w, game_h = anim_size(game_anim_path(slug))
        gw, gh = css_num(game_w), css_num(game_h)
        game_src = f"{prefix}{game_anim_rel(slug)}"
        game_poster = f"{prefix}{game_media_rel(slug, 'png')}"
        toggle = f"""
      <div class="view-toggle" data-tactics-views role="tablist" aria-label="Drill view">
        <button type="button" role="tab" data-view="practice" aria-selected="true">Practice drill</button>
        <button type="button" role="tab" data-view="game" aria-selected="false">5v5 game</button>
      </div>"""
        iframe_attrs = (
            f' data-practice-src="{anim_src}" data-game-src="{game_src}"'
            f' data-practice-w="{anim_w}" data-practice-h="{anim_h}"'
            f' data-game-w="{gw}" data-game-h="{gh}"'
        )
        lede = (
            f'<p class="lede" data-tactics-lede data-practice-lede="{esc(drill["subtitle"])}" '
            f'data-game-lede="{esc(drill["gameSubtitle"])}">{esc(drill["subtitle"])}</p>'
        )
        diagram_attrs = (
            f' data-tactics-diagram data-practice-src="{poster}" data-game-src="{game_poster}" '
            f'data-practice-alt="{esc(drill["diagramAlt"])}" data-game-alt="{esc(drill["gameDiagramAlt"])}"'
        )
        points_block = f"""    <section class="panel" aria-labelledby="points-heading">
      <h2 id="points-heading">Coaching points</h2>
      <ul class="points" data-tactics-copy="practice">
{points}
      </ul>
      <ul class="points" data-tactics-copy="game" hidden>
{game_points_html}
      </ul>
    </section>"""
        steps_block = f"""    <section class="panel" aria-labelledby="steps-heading">
      <h2 id="steps-heading">How it runs</h2>
      <ol class="steps" data-tactics-copy="practice">
{steps}
      </ol>
      <ol class="steps" data-tactics-copy="game" hidden>
{game_steps_html}
      </ol>
    </section>"""
        # silence unused
        _ = (game_png,)
    frame_attrs = ' data-tactics-frame' if drill.get("tacticsViews") else ""
    open_attrs = " data-tactics-open" if drill.get("tacticsViews") else ""
    watch = f"""    <section class="panel" aria-labelledby="watch-heading">
      <h2 id="watch-heading">Watch</h2>{toggle}
      <div class="anim-frame"{frame_attrs} style="--anim-w: {anim_w}; --anim-h: {anim_h}">
        <iframe class="drill-anim" src="{anim_src}" title="Animation of {esc(drill['title'])}" style="aspect-ratio: {anim_w} / {anim_h}" loading="lazy" scrolling="no" data-anim-w="{anim_w}" data-anim-h="{anim_h}"{iframe_attrs}></iframe>
      </div>
      <p class="anim-open"><a{open_attrs} href="{anim_src}">Open full screen</a></p>
    </section>"""
    builds_html = ""
    if parent is None and drill.get("builds_toward"):
        builds_html = thread_links_html(
            "Builds toward",
            [(f"tactics/{other}/", by_slug[other]["title"]) for other in drill["builds_toward"]],
        )
    blocks_html = ""
    incoming = blocks_map.get(slug) or []
    if incoming:
        blocks_html = thread_links_html(
            "Building blocks",
            [(f"{prefix}drills/{other}/", by_slug[other]["title"]) for other in incoming],
        )
    crumb = ""
    extra_head = ""
    if parent is not None:
        crumb = (
            f'    <nav class="crumb" aria-label="Breadcrumb">'
            f'<a href="{prefix}drills/{parent["slug"]}/">{esc(parent["title"])}</a>'
            f' <span aria-hidden="true">&gt;</span> '
            f'<span>Tactic: {esc(drill["title"])}</span>'
            f"</nav>\n"
        )
        extra_head = f'  <link rel="canonical" href="{esc(SITE_ORIGIN + "/drills/" + slug + "/")}">\n'
    if drill.get("clip"):
        extra_head += CLIP_STYLE
    body = f"""  <main id="content" class="wrap-read">
    <p class="back"><a href="{prefix}">All drills</a></p>
{crumb}    <header class="drill-head">{kicker}
      <h1>{esc(drill['title'])}</h1>
      {lede}
      {tag_list(drill, labels)}{series}
{builds_html}{blocks_html}      <div class="plan-row">{plan_button(slug, drill['title'])}</div>
    </header>

{watch}

    <section class="panel" aria-labelledby="diagram-heading">
      <h2 id="diagram-heading">Diagram</h2>
      <figure class="diagram">
        <img src="{poster}" width="{width}" height="{height}" alt="{esc(drill['diagramAlt'])}"{diagram_attrs}>
      </figure>
    </section>

{clip_section(drill, prefix)}{gallery_block(drill, prefix)}{points_block}

{steps_block}

    <section class="panel" aria-labelledby="files-heading">
      <h2 id="files-heading">Downloads</h2>
      <ul class="downloads">
{download_links(drill, prefix)}
      </ul>{edit_note}
    </section>{related_html}
  </main>
"""
    if parent is None:
        out_dir = ROOT / "drills" / slug
    else:
        out_dir = ROOT / "drills" / parent["slug"] / "tactics" / slug
    out_dir.mkdir(parents=True, exist_ok=True)
    title = f"{drill['title']} · Hockey Skills & Drills"
    (out_dir / "index.html").write_text(
        page_shell(title, prefix, body, page="drill", drill=slug, extra_head=extra_head),
        encoding="utf-8",
    )


def md_links(drill: dict, root_prefix: str, page_prefix: str) -> str:
    slug = drill["slug"]
    parts = [
        f"[Drill page]({page_prefix}{slug}/)",
        f"[Animation]({root_prefix}{anim_rel(slug)})",
        f"[PNG]({root_prefix}{media_rel(slug, 'png')})",
        f"[Excalidraw]({root_prefix}{media_rel(slug, 'excalidraw')})",
    ]
    if drill.get("excalidrawUrl"):
        parts.append(f"[Edit in Excalidraw]({drill['excalidrawUrl']})")
    return " · ".join(parts)


def gallery_block(drill: dict, prefix: str) -> str:
    """Optional extra stills (e.g. one diagram per puck position), listed in `gallery` in drills.json."""
    items = drill.get("gallery") or []
    if not items:
        return ""
    figs = []
    for item in items:
        src = f"{prefix}media/{drill['slug']}/{item['file']}"
        figs.append(
            f'      <figure class="diagram">\n'
            f'        <h3>{esc(item["title"])}</h3>\n'
            f'        <img src="{src}" alt="{esc(item["alt"])}" loading="lazy">\n'
            f'        <figcaption>{esc(item["caption"])}</figcaption>\n'
            f'      </figure>'
        )
    figs_html = "\n".join(figs)
    return f"""    <section class="panel" aria-labelledby="gallery-heading">
      <h2 id="gallery-heading">{esc(drill.get("galleryHeading", "More diagrams"))}</h2>
{figs_html}
    </section>

"""


def gallery_md(drill: dict) -> str:
    items = drill.get("gallery") or []
    if not items:
        return ""
    parts = [f"\n\n## {drill.get('galleryHeading', 'More diagrams')}\n"]
    for item in items:
        parts.append(
            f"### {item['title']}\n\n![{item['alt']}](../media/{drill['slug']}/{item['file']})\n\n{item['caption']}\n"
        )
    return "\n".join(parts)


def media_block(drill: dict) -> str:
    slug = drill["slug"]
    png = f"![{drill['diagramAlt']}](../{media_rel(slug, 'png')})"
    return (
        f"{png}\n\n"
        "The drill page embeds the HTML animation. The PNG is the still diagram and the home-page thumbnail."
    )


def write_drill_md(drill: dict, by_slug: dict[str, dict], labels: dict[str, str], blocks_map: dict) -> None:
    slug = drill["slug"]
    tags = ", ".join(f"`{tag}`" for tag in drill["tags"])
    points = "\n".join(f"- {point}" for point in drill["coachingPoints"])
    steps = "\n".join(f"{index}. {step}" for index, step in enumerate(drill["steps"], start=1))
    series = ""
    note = SERIES_NOTES.get(drill.get("series") or "")
    if note:
        series = f"\n{note}\n"
    builds = ""
    if drill.get("builds_toward"):
        lines = "\n".join(
            f"- [{by_slug[other]['title']}]({other}.md)" for other in drill["builds_toward"]
        )
        builds = f"\n## Builds toward\n\n{lines}\n"
    blocks = ""
    incoming = blocks_map.get(slug) or []
    if incoming:
        lines = "\n".join(f"- [{by_slug[other]['title']}]({other}.md)" for other in incoming)
        blocks = f"\n## Building blocks\n\n{lines}\n"
    related = ""
    if drill.get("related"):
        lines = "\n".join(f"- [{by_slug[other]['title']}]({other}.md)" for other in drill["related"])
        related_heading = "Same series" if drill.get("series") else "Related drills"
        related = f"\n## {related_heading}\n\n{lines}\n"
    edit_note = ""
    if not drill.get("excalidrawUrl"):
        edit_note = "\nOpen the Excalidraw file above in [Excalidraw](https://excalidraw.com) to change the diagram.\n"
    text = f"""# {drill['title']}

{drill['subtitle']}

**Tags:** {tags}
{series}
[All drills](../README.md) · {md_links(drill, '../', '')}

{media_block(drill)}{gallery_md(drill)}{clip_md(drill)}

## Coaching points

{points}

## How it runs

{steps}
{edit_note}{builds}{blocks}{related}
"""
    (ROOT / "drills" / f"{slug}.md").write_text(text, encoding="utf-8")


def write_readme(drills: list[dict], labels: dict[str, str]) -> None:
    template_path = ROOT / "scripts" / "readme_template.md"
    template = template_path.read_text(encoding="utf-8")
    if "{{DRILLS}}" not in template:
        raise SystemExit("scripts/readme_template.md is missing {{DRILLS}}")
    blocks = []
    for drill in drills:
        slug = drill["slug"]
        tag_line = ", ".join(f"`{tag}`" for tag in drill["tags"])
        blocks.append(
            f"### [{drill['title']}](drills/{slug}.md)\n\n"
            f"{drill['blurb']}\n\n"
            f"**Tags:** {tag_line}\n\n"
            f"[Note](drills/{slug}.md) · {md_links(drill, '', 'drills/')}\n"
        )
    readme = template.replace("{{DRILLS}}", "\n".join(blocks).rstrip() + "\n")
    (ROOT / "README.md").write_text(readme, encoding="utf-8")


def plan_catalog(data: dict, labels: dict[str, str]) -> str:
    catalog = []
    for drill in data["drills"]:
        slug = drill["slug"]
        width, height = anim_size(anim_path(slug))
        item = {
            "slug": slug,
            "title": drill["title"],
            "series": drill.get("series") or "",
            "tags": [labels[tag] for tag in drill["tags"]],
            "png": f"../{media_rel(slug, 'png')}",
            "anim": f"../{anim_rel(slug)}",
            "animW": width,
            "animH": height,
            "page": f"../drills/{slug}/",
            "alt": drill["diagramAlt"],
            "points": drill["coachingPoints"],
        }
        if drill.get("tacticsViews"):
            game_w, game_h = anim_size(game_anim_path(slug))
            item["tacticsViews"] = True
            item["gameAnim"] = f"../{game_anim_rel(slug)}"
            item["gameAnimW"] = game_w
            item["gameAnimH"] = game_h
            item["gamePng"] = f"../{game_media_rel(slug, 'png')}"
            item["gameAlt"] = drill["gameDiagramAlt"]
            item["gamePoints"] = drill["gameCoachingPoints"]
        catalog.append(item)
    return json.dumps(catalog, ensure_ascii=False).replace("<", "\\u003c")


def social_block(title: str, description: str, image: str, image_alt: str, url: str) -> str:
    def meta(attr: str, key: str, value: str) -> str:
        return f'  <meta {attr}="{esc(key)}" content="{esc(value)}">'

    lines = [
        meta("name", "description", description),
        meta("property", "og:type", "website"),
        meta("property", "og:title", title),
        meta("property", "og:description", description),
        meta("property", "og:url", url),
        meta("property", "og:image", image),
        meta("property", "og:image:alt", image_alt),
        meta("name", "twitter:card", "summary_large_image"),
        meta("name", "twitter:title", title),
        meta("name", "twitter:description", description),
        meta("name", "twitter:image", image),
        f'  <link rel="canonical" href="{esc(url)}">',
    ]
    return "<!--practice-social-->\n" + "\n".join(lines) + "\n<!--/practice-social-->"


def write_plan(data: dict, labels: dict[str, str]) -> None:
    blob = plan_catalog(data, labels)
    body = f"""  <main id="content" class="wrap plan-page">
    <header class="drill-head">
      <p class="kicker">On-ice coaching</p>
      <h1>Practice plan</h1>
      <p class="lede plan-lede">Add drills, set a time for each, and share a practice page for the phone at the rink. Share copies the link. Open the practice page for the QR code. Notes on each drill go with that link.</p>
    </header>
    <div class="plan-banner" id="plan-shared" hidden>
      <p id="plan-shared-text"></p>
      <div class="plan-actions">
        <a class="btn primary" id="plan-shared-practice" href="../practice/">Open practice page</a>
        <button class="btn" type="button" id="plan-load">Load into my plan</button>
      </div>
    </div>
    <div class="plan-banner" id="plan-import" hidden>
      <p id="plan-import-text">Save the practice plan in this browser to your account?</p>
      <div class="plan-actions">
        <button class="btn primary" type="button" id="plan-import-yes">Save it</button>
        <button class="btn" type="button" id="plan-import-no">Not now</button>
      </div>
    </div>
    <div class="plan-banner" id="plan-signin" hidden>
      <p id="plan-signin-text">Sign in to save this plan to your account. The copy in this browser stays either way.</p>
      <a class="btn primary" id="plan-signin-link" href="../account/">Sign in</a>
    </div>
    <p class="plan-print-title" id="plan-print-title"></p>
    <p class="plan-print-notes" id="plan-print-notes"></p>
    <div class="plan-tools" id="plan-tools">
      <label class="plan-title-label" for="plan-title">Plan title
        <input id="plan-title" type="text" maxlength="80" placeholder="Tuesday practice" autocomplete="off">
      </label>
      <div class="plan-when">
        <label class="plan-title-label" for="plan-date">Date
          <input class="plan-when-input" id="plan-date" type="date">
        </label>
        <label class="plan-title-label" for="plan-start">Start time
          <input class="plan-when-input" id="plan-start" type="time" step="60">
        </label>
      </div>
      <p class="plan-hint">Optional. A date and start time show a running clock on the practice page.</p>
      <label class="plan-title-label" id="plan-team-label" for="plan-team" hidden>Save to
        <select id="plan-team">
          <option value="">Just me</option>
        </select>
      </label>
      <p class="plan-hint" id="plan-team-hint" hidden>Just me keeps this plan private. A team shares it with that team's coaches.</p>
      <label class="plan-title-label" for="plan-notes">Practice notes
        <textarea id="plan-notes" maxlength="2000" rows="3" placeholder="Optional, for the bench"></textarea>
      </label>
      <div class="plan-actions" id="plan-save" hidden>
        <button class="btn primary" type="button" id="plan-save-btn">Save</button>
        <button class="btn" type="button" id="plan-save-new">Save as new</button>
      </div>
      <p class="plan-account-state" id="plan-account-state" hidden></p>
      <div class="plan-actions">
        <button class="btn primary" type="button" id="plan-share">Share</button>
        <a class="btn" id="plan-practice" href="../practice/">Open practice page</a>
        <button class="btn" type="button" id="plan-print">Print</button>
        <button class="btn danger" type="button" id="plan-clear">Clear plan</button>
      </div>
      <p class="plan-hint">Share copies the practice-page link. Open that page for a QR code to put on the bench or in the parent chat.</p>
      <p class="plan-status" id="plan-status" role="status"></p>
      <input class="plan-share-fallback" id="plan-share-fallback" type="text" readonly hidden>
    </div>
    <p class="plan-total" id="plan-total" hidden>0 drills · 0 min</p>
    <p class="empty" id="plan-empty" hidden>No drills in this plan yet. <a href="../">Browse drills</a> and use Add to plan.</p>
    <p class="empty" id="plan-shared-empty" hidden>Nothing in this link matched a drill in the library.</p>
    <ol class="plan-list" id="plan-list" aria-label="Drills in this plan"></ol>
  </main>
  <script type="application/json" id="drill-catalog">{blob}</script>
"""
    out = ROOT / "plan"
    out.mkdir(parents=True, exist_ok=True)
    title = "Practice plan · Hockey Skills & Drills"
    (out / "index.html").write_text(page_shell(title, "../", body, page="plan"), encoding="utf-8")


def write_practice(data: dict, labels: dict[str, str]) -> None:
    blob = plan_catalog(data, labels)
    first = data["drills"][0]
    image = "https://hockey.derekbraid.com/" + media_rel(first["slug"], "png")
    head = social_block(
        "Practice · Hockey Skills & Drills",
        "A shared practice plan with the diagrams, times, and coaching points.",
        image,
        first["diagramAlt"],
        "https://hockey.derekbraid.com/practice/",
    )
    prefix = "../"
    scripts = f'  <script src="{prefix}js/qrcode.js?v={asset_version("js/qrcode.js")}"></script>\n'
    body = f"""  <main id="content" class="wrap practice-page">
    <header class="drill-head practice-head">
      <p class="kicker">Practice</p>
      <h1 id="practice-title">Practice</h1>
      <p class="practice-summary" id="practice-summary"></p>
      <p class="practice-plan-notes" id="practice-plan-notes" hidden></p>
      <div class="practice-toolbar">
        <button class="btn primary" type="button" id="practice-qr">QR code</button>
        <button class="btn" type="button" id="practice-copy">Copy link</button>
        <button class="btn" type="button" id="practice-share" hidden>Share</button>
      </div>
      <p class="plan-status" id="practice-status" role="status"></p>
    </header>
    <p class="practice-skipped" id="practice-skipped" hidden></p>
    <p class="empty" id="practice-empty" hidden></p>
    <ol class="practice-list" id="practice-list" aria-label="Drills in this practice"></ol>
    <section class="practice-cta" aria-labelledby="practice-cta-heading">
      <h2 id="practice-cta-heading">Build your own plan free</h2>
      <p>Pick the drills, set the times, and share a practice page like this one. No account needed.</p>
      <a class="btn primary" href="../plan/">Build your own plan free</a>
    </section>
    <p class="practice-edit"><a id="practice-edit" href="../plan/">Edit this plan in the builder</a></p>
  </main>
  <dialog class="practice-qr-dialog" id="practice-qr-dialog" aria-labelledby="practice-qr-heading">
    <h2 id="practice-qr-heading">Scan this practice</h2>
    <div class="practice-qr-pad" id="practice-qr-code"></div>
    <p class="practice-qr-url" id="practice-qr-url"></p>
    <div class="practice-qr-actions">
      <button class="btn" type="button" id="practice-qr-copy">Copy link</button>
      <button class="btn" type="button" id="practice-qr-share" hidden>Share</button>
      <button class="btn" type="button" id="practice-qr-close">Close</button>
    </div>
    <p class="plan-status" id="practice-qr-status" role="status"></p>
  </dialog>
  <script type="application/json" id="drill-catalog">{blob}</script>
"""
    text = page_shell(
        "Practice · Hockey Skills & Drills",
        prefix,
        body,
        page="practice",
        extra_head=head + "\n",
        extra_scripts=scripts,
    )
    out = ROOT / "practice"
    out.mkdir(parents=True, exist_ok=True)
    (out / "index.html").write_text(text, encoding="utf-8")
    (out / "shell.html").write_text(text, encoding="utf-8")


def write_practice_drills(data: dict) -> None:
    drills = {}
    for drill in data["drills"]:
        slug = drill["slug"]
        drills[slug] = {
            "title": drill["title"],
            "png": "/" + media_rel(slug, "png"),
            "alt": drill["diagramAlt"],
        }
    payload = json.dumps(drills, ensure_ascii=False, indent=2).replace("<", "\\u003c")
    text = (
        "// Generated by scripts/build_site.py. Do not edit.\n"
        "export interface PracticeDrill {\n"
        "  title: string\n"
        "  png: string\n"
        "  alt: string\n"
        "}\n\n"
        "export const PRACTICE_DRILLS: Record<string, PracticeDrill> = "
        + payload
        + "\n"
    )
    (ROOT / "lib" / "practice-drills.ts").write_text(text, encoding="utf-8")


def write_plans() -> None:
    body = """  <main id="content" class="wrap-read plans-page">
    <header class="drill-head">
      <p class="kicker">On-ice coaching</p>
      <h1>Plans</h1>
      <p class="lede">Practice plans, newest first. Open one to keep editing it.</p>
    </header>
    <p class="plans-toolbar"><a class="btn primary" href="../plan/">New plan</a></p>
    <div id="plans-local" hidden></div>
    <div id="plans-unavailable" hidden>
      <p>Saving plans to an account is not available on this copy of the site. You can still build a practice plan in this browser.</p>
    </div>
    <div id="plans-out" hidden>
      <p id="plans-out-text">Sign in to see the practice plans saved to your account.</p>
      <p><a class="btn primary" id="plans-signin" href="../account/">Sign in</a></p>
    </div>
    <div id="plans-in" hidden>
      <div class="plan-banner" id="plans-import" hidden>
        <p>Save the practice plan in this browser to your account?</p>
        <div class="plan-actions">
          <button class="btn primary" type="button" id="plans-import-yes">Save it</button>
          <button class="btn" type="button" id="plans-import-no">Not now</button>
        </div>
      </div>
      <p class="empty" id="plans-empty" hidden>No saved plans yet. Use New plan, then tap Save.</p>
      <ul class="plans-list" id="plans-list"></ul>
    </div>
    <p class="plan-status" id="plans-status" role="status"></p>
  </main>
"""
    out = ROOT / "plans"
    out.mkdir(parents=True, exist_ok=True)
    title = "Plans · Hockey Skills & Drills"
    (out / "index.html").write_text(page_shell(title, "../", body, page="plans"), encoding="utf-8")


def write_account() -> None:
    body = """  <main id="content" class="wrap-read account-page">
    <header class="drill-head">
      <p class="kicker">On-ice coaching</p>
      <h1 id="account-title">My plans</h1>
      <p class="lede" id="account-intro">Create a free account or sign in to save practice plans across phones and browsers. With no account, a plan stays in this browser, and share links still work.</p>
    </header>
    <div id="account-unavailable" hidden>
      <p id="account-unavailable-text">Saving plans to an account is not available on this copy of the site. You can still build a practice plan in this browser.</p>
      <p><a class="btn" href="../plan/">Open the practice plan</a></p>
    </div>
    <div id="account-out" hidden>
      <div class="account-methods">
        <button class="btn primary" type="button" id="account-google" hidden>Continue with Google</button>
        <p class="account-or" id="account-or" hidden>or</p>
        <form id="account-email" hidden>
          <p class="plan-hint" id="account-email-hint">New here or coming back, use your email. We'll send one link to create your free account or sign in. No password.</p>
          <label class="plan-title-label" for="account-email-input">Email
            <input id="account-email-input" name="email" type="email" autocomplete="email" inputmode="email" required placeholder="you@example.com">
          </label>
          <button class="btn primary" type="submit">Email me a link</button>
        </form>
      </div>
    </div>
    <div id="account-in" hidden>
      <p class="account-user" id="account-user"></p>
      <div class="plan-banner" id="account-import" hidden>
        <p>Save the practice plan in this browser to your account?</p>
        <div class="plan-actions">
          <button class="btn primary" type="button" id="account-import-yes">Save it</button>
          <button class="btn" type="button" id="account-import-no">Not now</button>
        </div>
      </div>
      <p class="empty" id="account-empty" hidden>No saved plans yet. <a href="../plan/">Build one</a>, then tap Save.</p>
      <ul class="account-list" id="account-list"></ul>
      <div class="account-actions account-footer-actions">
        <a class="btn" href="../plan/">Practice plan</a>
        <button class="btn" type="button" id="account-signout">Sign out</button>
        <button class="btn danger" type="button" id="account-delete">Delete account and saved plans</button>
      </div>
    </div>
    <section class="account-privacy">
      <h2>Privacy</h2>
      <p>An account stores the name, email address, and profile photo from the sign-in provider, plus the practice plans you save. A practice-page link includes the drills, times, and any notes you put on that plan. It does not include your account. A plan saved to a team is visible to that team's coaches. A plan saved as "Just me" is visible only to you. Delete account removes that profile, the teams you own, and every plan saved to your account.</p>
      <p>To see which drills get used, the site counts page views and plan actions with a random ID kept in this browser. It does not use cookies for this and does not record your email, IP address, or device details.</p>
    </section>
    <p class="plan-status" id="account-status" role="status"></p>
  </main>
"""
    out = ROOT / "account"
    out.mkdir(parents=True, exist_ok=True)
    title = "My plans · Hockey Skills & Drills"
    (out / "index.html").write_text(page_shell(title, "../", body, page="account"), encoding="utf-8")


CONTACT_EMAIL = "derekbraid@mail.grokbot.com"
LEGAL_EFFECTIVE = "October 9, 2026"
PRIVACY_EFFECTIVE = "December 8, 2026"

PRIVACY_BODY = f"""  <main id="content" class="wrap-read legal-page">
    <header class="drill-head">
      <p class="kicker">Hockey Skills &amp; Drills</p>
      <h1>Privacy policy</h1>
      <p class="lede">Effective {PRIVACY_EFFECTIVE}. This page explains what the site collects, why, and how to delete it.</p>
    </header>

    <h2>Who runs this site</h2>
    <p>Hockey Skills &amp; Drills (hockey.derekbraid.com) is a free drill library run by Derek Braid in Ontario, Canada. Questions: <a href="mailto:{CONTACT_EMAIL}">{CONTACT_EMAIL}</a>.</p>

    <h2>You can use the site without an account</h2>
    <p>Browsing drills and building a practice plan do not need an account. A plan you build without signing in stays in your browser's local storage. A practice-page link contains the drills, times, title, and any date, start time, or notes you included. It does not include your account, email, or saved-plan id. Anyone with the link can open that practice page.</p>

    <h2>If you sign in</h2>
    <p>You can sign in with Google or, when it is turned on, with a sign-in link sent to your email. When you sign in we store:</p>
    <ul>
      <li>Your name, email address, and profile photo link from Google (or just your email address if you use an email link).</li>
      <li>The account link Google returns at sign-in, including its sign-in tokens. We do not use them to access anything else in your Google account.</li>
      <li>A session record and a secure sign-in cookie so you stay signed in, for up to 30 days.</li>
      <li>The practice plans you save: titles, drills, times, notes, an optional practice date, and an optional team. A plan with no team is visible only to you. A plan saved to a team is visible to the coaches on that team.</li>
      <li>Teams you create or join: the team name, age group, season, and schedule link, plus the roster (first name, a one-letter last initial if you have it, jersey numbers, and position). No full last names and no parent or guardian details. Rosters and lineups are visible only to coaches on that team. A lineup share link, if you turn one on, shows the players placed on that lineup and the three stars to anyone with the link. Coach's notes stay with the team's coaches unless you turn on "Include coach's notes on the share link" for that lineup.</li>
    </ul>

    <h2>Google user data</h2>
    <p>We ask Google only for your basic profile (name, email address, and profile photo) and use it only to sign you in and show who is signed in. We do not use it for ads, do not sell it, and do not share it with anyone except the service providers below that run the site. Hockey Skills &amp; Drills' use and transfer of information received from Google APIs adheres to the <a href="https://developers.google.com/terms/api-services-user-data-policy">Google API Services User Data Policy</a>, including the Limited Use requirements.</p>

    <h2>Feedback you send us</h2>
    <p>The request-a-drill and feedback form stores the type of note, your message, an optional email address if you want a reply, and an optional age group. These notes are visible only to Derek. They are not published on the site. We use the optional email only to reply to you. To stop abuse, the form also counts submissions with a one-way hash of your IP address, not the address itself.</p>

    <h2>Usage statistics</h2>
    <ul>
      <li><strong>Vercel Web Analytics</strong> counts page views in aggregate (pages, referring sites, country, device type). It sets no cookies.</li>
      <li><strong>Our own event log</strong> counts actions like viewing a drill, opening a practice page, showing its QR code, adding a drill to a plan, saving, sharing, or printing a plan, and signing in. Each event has a random ID kept in your browser's local storage, and your account ID if you are signed in. We do not use cookies for this, and the log does not store your email, IP address, or browser details.</li>
    </ul>

    <h2>Security and abuse limits</h2>
    <p>To stop abuse, the site counts sign-in emails and plan changes. Those counters store a one-way hash of your IP address, email address, or account ID, not the value itself, and are cleared after about a day.</p>

    <h2>Cookies and browser storage</h2>
    <p>The only cookies are the ones needed for sign-in (session, security check, and return page). The site keeps your unsaved plan, the random analytics ID, and whether you have dismissed the "Start here" welcome banner in your browser's local storage. Clearing your browser data removes them.</p>

    <h2>Who processes data for us</h2>
    <ul>
      <li><strong>Vercel</strong> hosts the site and runs the sign-in and plan features. Like any web host, it handles IP addresses to serve pages.</li>
      <li><strong>Neon</strong> hosts the Postgres database that holds accounts, teams, rosters, lineups, saved plans, feedback notes, and the event log.</li>
      <li><strong>Google</strong> handles Google sign-in.</li>
      <li><strong>Resend</strong> will send email sign-in links once email sign-in is turned on. It receives only your email address and the link.</li>
    </ul>
    <p>These providers may store data outside Canada, including in the United States.</p>

    <h2>What we never do</h2>
    <p>No ads, no selling or renting your data, and no sharing it for marketing.</p>

    <h2>Delete your account</h2>
    <p>Sign in, open <a href="../account/">My plans</a>, and tap <strong>Delete account and saved plans</strong>. That removes your profile, sign-in records, and every saved plan right away. Past usage events stay only as anonymous counts with your account ID removed. You can also email <a href="mailto:{CONTACT_EMAIL}">{CONTACT_EMAIL}</a> to ask for a copy or deletion of your data.</p>

    <h2>Changes</h2>
    <p>If this policy changes, the new version will be posted here with a new effective date.</p>
  </main>
"""

TERMS_BODY = f"""  <main id="content" class="wrap-read legal-page">
    <header class="drill-head">
      <p class="kicker">Hockey Skills &amp; Drills</p>
      <h1>Terms of use</h1>
      <p class="lede">Effective {LEGAL_EFFECTIVE}. By using the site you agree to these terms.</p>
    </header>

    <h2>A free coaching resource</h2>
    <p>Hockey Skills &amp; Drills is a free drill library run by Derek Braid in Ontario, Canada. It is provided as is and may change or go offline at any time.</p>

    <h2>Safety is the coach's job</h2>
    <p>Drills are for general information only. Coaches are responsible for on-ice safety and supervision, and for choosing drills that suit their players' age, skill, and equipment. Follow your league's and Hockey Canada's safety rules.</p>

    <h2>Accounts</h2>
    <p>An account is optional. It saves your practice plans and, if you create one, your teams. Keep it to your own use. Accounts may be removed for abuse, such as attacking the site or using it to send spam. You can delete your account at any time from <a href="../account/">My plans</a>.</p>

    <h2>Content</h2>
    <p>The drills, diagrams, and animations are owned by Derek Braid. You may use them, print them, and share links to them for coaching your own teams. Please do not republish or sell them without permission.</p>

    <h2>No warranty</h2>
    <p>The site comes with no warranty of any kind. To the extent the law allows, Derek Braid is not liable for any injury, loss, or damage from using the site or its drills.</p>

    <h2>Law</h2>
    <p>These terms are governed by the laws of Ontario and the federal laws of Canada that apply there.</p>

    <h2>Contact</h2>
    <p><a href="mailto:{CONTACT_EMAIL}">{CONTACT_EMAIL}</a>. See also the <a href="../privacy/">privacy policy</a>.</p>
  </main>
"""


def post_html(text: str, by_slug: dict) -> str:
    """Escape text, then turn {drill:slug}, [label](https://...), **bold** and *italic* into HTML."""
    out = esc(text)
    def drill_link(match):
        slug = match.group(1)
        if slug not in by_slug:
            raise SystemExit(f"post links unknown drill {slug}")
        return f'<a href="../../drills/{slug}/">{esc(by_slug[slug]["title"])}</a>'
    out = re.sub(r"\{drill:([a-z0-9-]+)\}", drill_link, out)
    out = re.sub(r"\[([^\]]+)\]\((https://[^)\s]+)\)", r'<a href="\2" rel="noopener">\1</a>', out)
    out = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", out)
    out = re.sub(r"\*(.+?)\*", r"<em>\1</em>", out)
    return out


def post_plain(text: str) -> str:
    """Drop **bold** and *italic* markers for an attribute value."""
    return text.replace("**", "").replace("*", "")


def load_posts() -> list[dict]:
    path = ROOT / "content" / "posts.json"
    if not path.is_file():
        return []
    posts = json.loads(path.read_text(encoding="utf-8"))
    for post in posts:
        if not SLUG_RE.match(post["slug"]) or not ADDED_RE.match(post["date"]):
            raise SystemExit(f"bad post slug or date: {post['slug']}")
    return sorted(posts, key=lambda post: post["date"], reverse=True)


def heading_id(text: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")
    return slug


def post_date_label(value: str) -> str:
    year, month, day = (int(part) for part in value.split("-"))
    names = ("January", "February", "March", "April", "May", "June", "July",
             "August", "September", "October", "November", "December")
    return f"{names[month - 1]} {day}, {year}"


def post_drill_slugs(post: dict) -> list[str]:
    slugs = []
    for section in post["sections"]:
        for slug in section.get("drills") or []:
            if slug not in slugs:
                slugs.append(slug)
    return slugs


def section_clip_drill(section: dict, by_slug: dict, post_slug: str) -> dict | None:
    """A post section may name the drill slug whose clip to show."""
    if "clip" not in section or section["clip"] is None:
        return None
    slug = section["clip"]
    label = f"{post_slug} section {section.get('h', '')!r}"
    if not isinstance(slug, str) or slug not in by_slug:
        raise SystemExit(f"{label} clip must name a drill")
    drill = by_slug[slug]
    if not drill.get("clip"):
        raise SystemExit(f"{label} clip {slug} has no video")
    return drill


def post_clip_figure(drill: dict, prefix: str = "../../") -> str:
    """Same player as the drill page. The caption links the drill, not the external source."""
    clip = drill["clip"]
    slug = drill["slug"]
    src = f"{prefix}media/{slug}/{clip['file']}"
    poster = f"{prefix}media/{slug}/{clip['poster']}"
    width, height = image_size(ROOT / "media" / slug / clip["poster"])
    href = f"{prefix}drills/{slug}/"
    caption = f'{esc(clip["caption"])} <a href="{href}">{esc(drill["title"])}</a>'
    return (
        f'    <figure class="clip-frame" style="--clip-w: {width}; --clip-h: {height}">\n'
        f'      <video src="{esc(src)}" width="{width}" height="{height}" controls playsinline preload="metadata" poster="{esc(poster)}"></video>\n'
        f"      <figcaption>{caption}</figcaption>\n"
        f"    </figure>"
    )


def post_video_urls(video: dict, label: str) -> tuple[str, str, str]:
    """Return the nocookie embed src, the watch-page fallback, and the plain title."""
    vid = video.get("id") if isinstance(video, dict) else None
    title = video.get("title") if isinstance(video, dict) else None
    if not isinstance(vid, str) or not YOUTUBE_ID_RE.fullmatch(vid):
        raise SystemExit(f"{label} video id must be an 11-character YouTube id")
    if not isinstance(title, str) or not title.strip():
        raise SystemExit(f"{label} video needs a title")
    start = video.get("start")
    if "start" in video and (type(start) is not int or start < 1):
        raise SystemExit(f"{label} video start must be a positive number of seconds")
    src = f"https://www.youtube-nocookie.com/embed/{vid}"
    watch = f"https://www.youtube.com/watch?v={vid}"
    if start is not None:
        src += f"?start={start}"
        watch += f"&t={start}s"
    return src, watch, post_plain(title)


def post_video_figure(video: dict, by_slug: dict, label: str) -> str:
    src, watch, plain = post_video_urls(video, label)
    return (
        f'    <figure class="post-video">\n'
        f'      <div class="post-video-frame">\n'
        f'        <iframe src="{esc(src)}" title="{esc(plain)}" loading="lazy" '
        f'allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" '
        f'referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>\n'
        f"      </div>\n"
        f'      <figcaption><a href="{esc(watch)}" rel="noopener">{post_html(video["title"], by_slug)}</a></figcaption>\n'
        f"    </figure>"
    )


def post_try_line(block: dict, by_slug: dict, label: str) -> str:
    slugs = block.get("drills") or []
    if not slugs:
        return ""
    sep = block.get("drillSep", ", ")
    if sep not in (", ", " or "):
        raise SystemExit(f"{label} drillSep must be ', ' or ' or '")
    links = []
    for slug in slugs:
        if slug not in by_slug:
            raise SystemExit(f"{label} links unknown drill {slug}")
        links.append(f'<a href="../../drills/{slug}/">{esc(by_slug[slug]["title"])}</a>')
    return f'    <p class="post-drills"><strong>Try it:</strong> {sep.join(links)}</p>'


def render_post_block(block: dict, by_slug: dict, post_slug: str, heading: str) -> list[str]:
    """One h2 section, or an h3 part inside it. Same order as the rest of the post."""
    if heading not in {"h2", "h3"}:
        raise SystemExit(f"{post_slug} has a bad heading {heading}")
    label = f"{post_slug} {heading} {block.get('h', '')!r}"
    if not isinstance(block.get("h"), str) or not block["h"].strip():
        raise SystemExit(f"{post_slug} section is missing a heading")
    hid = heading_id(block["h"])
    id_attr = f' id="{esc(hid)}"' if hid else ""
    parts = [f'    <{heading}{id_attr}>{esc(block["h"])}</{heading}>']
    for para in block.get("p") or []:
        parts.append(f"    <p>{post_html(para, by_slug)}</p>")
    if block.get("bullets"):
        items = "\n".join(f"      <li>{post_html(item, by_slug)}</li>" for item in block["bullets"])
        parts.append(f"    <ul>\n{items}\n    </ul>")
    videos = block.get("videos") or []
    if videos:
        parts.append('    <p class="post-drills"><strong>Watch:</strong></p>')
        for video in videos:
            parts.append(post_video_figure(video, by_slug, label))
    note = block.get("note")
    if note:
        if not isinstance(note, str):
            raise SystemExit(f"{label} note must be a string")
        parts.append(f"    <p>{post_html(note, by_slug)}</p>")
    try_line = post_try_line(block, by_slug, label)
    if try_line:
        parts.append(try_line)
    shown = section_clip_drill(block, by_slug, post_slug) if heading == "h2" else None
    if shown:
        parts.append(post_clip_figure(shown))
    return parts


def post_has_videos(post: dict) -> bool:
    for section in post["sections"]:
        if section.get("videos"):
            return True
        for sub in section.get("subsections") or []:
            if sub.get("videos"):
                return True
    return False


SKATING_GUIDE_DRILLS = {
    "u9": [
        ("one-foot-glides", ""),
        ("edge-work-boards", ""),
        ("cone-weave", ""),
        ("backward-c-cuts", ""),
        ("stops-and-starts", ""),
        ("four-lane-warmup", "easy pace"),
    ],
    "u11": [
        ("explosive-starts-race", ""),
        ("stops-and-starts", ""),
        ("tight-turns-dots", ""),
        ("tight-turn-then-explode", ""),
        ("figure-8-pivots", ""),
        ("crossover-circles", ""),
        ("crossover-circles-pivots", ""),
        ("lateral-step-overs", ""),
        ("cone-relay-with-pucks", ""),
        ("circle-bump-passes", ""),
        ("gates-game", ""),
    ],
    "u13": [
        ("full-ice-figure-8-shot", ""),
        ("stickhandling-obstacle-course", ""),
        ("backward-transition-passing", ""),
        ("four-lane-warmup", "one-handed puck carry at speed"),
        ("tight-turn-then-explode", ""),
        ("10-and-2-heel-to-heel", ""),
        ("crossover-circles-pivots", ""),
        ("circle-swing-double-shot", ""),
        ("corner-pass-blue-line-shot", ""),
        ("puck-protection-circle", ""),
        ("gates-game", ""),
    ],
}


def require_drill(by_slug: dict, slug: str, label: str) -> dict:
    drill = by_slug.get(slug)
    if not drill:
        raise SystemExit(f"{label} links unknown drill {slug}")
    return drill


def skating_drill_items(pairs: list, by_slug: dict, prefix: str, label: str) -> str:
    items = []
    for slug, note in pairs:
        drill = require_drill(by_slug, slug, label)
        extra = f' <span class="stage-note">({esc(note)})</span>' if note else ""
        items.append(
            f'          <li><a href="{prefix}drills/{esc(slug)}/">{esc(drill["title"])}</a>{extra}</li>'
        )
    return "\n".join(items)


def skating_drill_cards(drills: list, labels: dict[str, str], prefix: str) -> str:
    cards = []
    for drill in drills:
        if "skating" not in drill["tags"]:
            continue
        slug = drill["slug"]
        series = ""
        if drill.get("series"):
            series = f'\n          <p class="series">{esc(drill["series"])}</p>'
        cards.append(
            f"""      <article class="card" data-tags="{' '.join(drill['tags'])}" data-added="{esc(drill['added'])}">
        <a class="card-link" href="{prefix}drills/{slug}/">
          <span class="card-media">
            <img src="{prefix}{media_rel(slug, 'png')}" alt="">
          </span>
          <div class="card-body">{series}
            <h2>{esc(drill['title'])}</h2>
            <p class="blurb">{esc(drill['blurb'])}</p>
            {tag_list(drill, labels)}
          </div>
        </a>
        <div class="card-actions">
          {plan_button(slug, drill['title'])}
        </div>
      </article>"""
        )
    if not cards:
        raise SystemExit("skating guide found no skating-tagged drills")
    return "\n".join(cards)


def write_skating(data: dict, labels: dict[str, str]) -> None:
    by_slug = {drill["slug"]: drill for drill in data["drills"]}
    prefix = "../"
    for stage, pairs in SKATING_GUIDE_DRILLS.items():
        for slug, _note in pairs:
            require_drill(by_slug, slug, f"skating guide {stage}")
    posts = {post["slug"]: post for post in load_posts()}
    matheson = posts.get("paul-matheson-skating-lessons")
    if not matheson:
        raise SystemExit("skating guide needs the Paul Matheson skating post")
    stops_heading = "Stops, starts and turns: what to look for"
    if not any(section.get("h") == stops_heading for section in matheson["sections"]):
        raise SystemExit("Matheson post is missing the stops, starts and turns section")
    stops_href = f"{prefix}posts/paul-matheson-skating-lessons/#{heading_id(stops_heading)}"
    matheson_href = f"{prefix}posts/paul-matheson-skating-lessons/"
    title = "U9–U13 Skating Guide"
    summary = (
        "A plain-language path for parents: posture and balance first, then edges, "
        "then starts, stops and turns, then speed with the puck."
    )
    u9_drills = skating_drill_items(SKATING_GUIDE_DRILLS["u9"], by_slug, prefix, "skating guide U9")
    u11_drills = skating_drill_items(SKATING_GUIDE_DRILLS["u11"], by_slug, prefix, "skating guide U11")
    u13_drills = skating_drill_items(SKATING_GUIDE_DRILLS["u13"], by_slug, prefix, "skating guide U13")
    cards = skating_drill_cards(data["drills"], labels, prefix)
    skating_count = sum(1 for drill in data["drills"] if "skating" in drill["tags"])
    body = f"""  <main id="content" class="wrap skating-page">
    <header class="drill-head">
      <p class="kicker">For parents and families</p>
      <h1>{esc(title)}</h1>
      <p class="lede">A clear path from first good habits to skating with the puck, written for a parent watching from the stands.</p>
    </header>
    <p class="skating-print-row"><a class="btn" href="checklist/">Print checklist</a></p>

    <section aria-labelledby="start-here">
      <h2 id="start-here">Start here: how to become a great skater</h2>
      <p>Great skating is built in a simple order. First comes posture and balance: standing tall, staying steady, and keeping the head up. Next come edges, the two sides of the skate blade that let a player glide, lean, and stop. Then come starts, stops, and turns, so a player can change speed and direction without panic. Last comes speed with the puck, under pressure, when the game gets busy and someone is chasing.</p>
      <p>You do not need hockey jargon to help. Watch a few simple things from the stands, pick one or two drills that match your player's age, and keep the work short and calm. Jump to the stage that fits, or start at the beginning.</p>
      <ul class="skating-jump">
        <li><a href="#u9">U9</a></li>
        <li><a href="#u11">U11</a></li>
        <li><a href="#u13">U13</a></li>
        <li><a href="#off-ice">Off-ice</a></li>
        <li><a href="#all-drills">All skating drills</a></li>
      </ul>
    </section>

    <section aria-labelledby="coach-ideas">
      <h2 id="coach-ideas">Big ideas from NHL skating coaches</h2>
      <p>These coaches teach at the highest level. The same ideas help a young player: stay tall, find balance, and make the skating look easy.</p>
      <div class="coach-grid">
        <article class="coach-card">
          <p class="coach-credit">Paul Matheson</p>
          <h3>Posture first</h3>
          <p>Head up, shoulders back, elbows bent and swinging. If the upper body is folded over, the legs spend their strength just staying upright.</p>
        </article>
        <article class="coach-card">
          <p class="coach-credit">Barb Underhill</p>
          <h3>Find the “sweet spot” on the blade</h3>
          <p>Balance over the ball of the foot, not the heels. That middle spot is where a player can push, glide, and change direction.</p>
        </article>
        <article class="coach-card">
          <p class="coach-credit">Laura Stamm</p>
          <h3>Push with the whole blade</h3>
          <p>Her “one-third, one-third, one-third” push runs from heel to middle to a toe flick, so the stride uses the whole blade.</p>
        </article>
        <article class="coach-card">
          <p class="coach-credit">Besa Tsintsadze</p>
          <h3>Balance, Efficiency, Speed, Agility</h3>
          <p>His four building blocks, trained in that order. Speed and agility come after a player can stand tall and move without wasted motion.</p>
        </article>
        <article class="coach-card">
          <p class="coach-credit">Dawn Braid</p>
          <h3>Edges and transitions</h3>
          <p>Clean pivots, deep edge control, and keeping the body stacked through direction changes, so the player stays over the skates when the play turns.</p>
        </article>
        <article class="coach-card">
          <p class="coach-credit">Tracy Tutton</p>
          <h3>Smooth over frantic</h3>
          <p>Great skating looks fluid and balanced, not rushed. Quiet feet and a calm upper body beat a lot of busy, choppy steps.</p>
        </article>
      </div>
    </section>

    <section aria-labelledby="from-the-stands">
      <h2 id="from-the-stands">What to look for from the stands</h2>
      <p>You can learn a lot without stepping on the ice. Pick one game or practice and answer yes or no.</p>
      <article class="check-card">
        <h3>Five quick checks</h3>
        <ul class="check-list">
          <li>Does your player look tall and balanced, or folded over the ice?</li>
          <li>Does snow fly on stops to both sides?</li>
          <li>Can they skate backwards without wobbling or looking down the whole way?</li>
          <li>Are the first three steps quick and low, or slow and upright?</li>
          <li>Can they keep the head up while carrying the puck?</li>
        </ul>
      </article>
    </section>

    <section aria-labelledby="path-by-age">
      <h2 id="path-by-age">Your path by age</h2>
      <p>Ages overlap, and every player moves at a different pace. Use the stage that matches what you see, then stay there until the “ready” line feels true most nights.</p>

      <article class="stage-card" id="u9">
        <p class="kicker">Ages 7–8</p>
        <h3>U9 — Balance and edges</h3>
        <p>This stage is about feeling steady. A U9 player should spend more time gliding, balancing on one skate, and using the edges than racing for top speed.</p>
        <h3>From the stands</h3>
        <ul>
          <li>Head up more often than looking at the ice.</li>
          <li>Can glide a few steps on one foot without putting the other skate down right away.</li>
          <li>Starts to stop with a scrape, even if only one side works well.</li>
          <li>Tries skating backwards in a straight line.</li>
        </ul>
        <h3>On-ice focus</h3>
        <p>Slow, quiet reps. One-foot balance, easy edges, a simple weave, backwards C-cuts, and short stops and starts. Keep the pace easy on the warm-up so posture stays tall.</p>
        <h3>Drills to try</h3>
        <ul class="stage-drills">
{u9_drills}
        </ul>
        <p class="ready"><strong>Ready for the next stage when…</strong> your player can glide on each foot, stop on both sides without falling, and skate backwards with the head up.</p>
      </article>

      <article class="stage-card" id="u11">
        <p class="kicker">Ages 9–10</p>
        <h3>U11 — Starts, stops, turns, and pivots</h3>
        <p>Now the game asks for change: stop, start, turn, and switch from forwards to backwards. Straight-line speed matters less than getting going again after a stop or a turn.</p>
        <h3>From the stands</h3>
        <ul>
          <li>Stops throw snow, and the player can leave again quickly.</li>
          <li>Turns stay tight around a dot or a cone instead of swinging wide.</li>
          <li>Pivots from forwards to backwards happen without a full stop.</li>
          <li>Crossovers show up on a circle, even if they are still uneven.</li>
        </ul>
        <h3>On-ice focus</h3>
        <p>Short races, hockey stops, tight turns, figure-8 pivots, and crossovers. Add a puck once the feet stay quiet. Keep sessions playful: whistles, partners, and “go when I point.”</p>
        <p>For a closer look at stops, starts, and turns, read <a href="{stops_href}">Stops, starts and turns: what to look for</a> in the Paul Matheson skating notes.</p>
        <h3>Drills to try</h3>
        <ul class="stage-drills">
{u11_drills}
        </ul>
        <p class="ready"><strong>Ready for the next stage when…</strong> your player can stop both ways, restart quickly, turn tightly, and pivot without losing balance, including with a puck on the stick.</p>
      </article>

      <article class="stage-card" id="u13">
        <p class="kicker">Ages 11–12</p>
        <h3>U13 — Speed with the puck, under pressure</h3>
        <p>The skating now has to hold up when the puck is on the stick and someone is closing in. The player still needs the earlier habits: tall posture, clean edges, and quick first steps.</p>
        <h3>From the stands</h3>
        <ul>
          <li>Carries the puck at speed without staring at it the whole way.</li>
          <li>Protects the puck on a turn or along the boards.</li>
          <li>Can skate backwards, pivot, and still make a pass.</li>
          <li>Joins a rush or a small-area game without the feet falling apart.</li>
          <li>Can open the hips into a 10-and-2 heel-to-heel glide, sell a cut, and explode into open ice.</li>
        </ul>
        <h3>On-ice focus</h3>
        <p>Full-ice patterns, obstacle courses, backwards transitions, one-handed carries at speed, and 10-and-2 / heel-to-heel deception. Finish with games that force decisions, so skating shows up under a little pressure.</p>
        <h3>Drills to try</h3>
        <ul class="stage-drills">
{u13_drills}
        </ul>
        <p class="ready"><strong>Ready for the next stage when…</strong> your player can skate, carry, stop, and change direction in traffic while still looking like the same tall, balanced skater from earlier stages.</p>
      </article>
    </section>

    <section aria-labelledby="off-ice">
      <h2 id="off-ice">Off-ice training at home</h2>
      <p>Keep this to bodyweight only. Form matters more than reps. Stop if anything hurts. Other sports and free play count too: soccer, swimming, tag, and time outside all help balance and coordination.</p>
      <div class="off-ice-grid">
        <article class="off-ice-card">
          <p class="kicker">U9</p>
          <h3>10 minutes, 2–3 times a week, game-like</h3>
          <ul>
            <li>Bear crawls and crab walks, about 20 seconds.</li>
            <li>One-foot balance, 15–30 seconds each side.</li>
            <li>Soft two-foot line jumps.</li>
            <li>Skipping and one-foot hops.</li>
            <li>Hallway side shuffles.</li>
          </ul>
        </article>
        <article class="off-ice-card">
          <p class="kicker">U11</p>
          <h3>10–15 minutes, 3 times a week</h3>
          <p>This builds on the home list from Paul Matheson’s skating notes: balance, core, and single-leg strength, kept short.</p>
          <ul>
            <li>30-second one-foot balance, eyes closed or tossing a ball.</li>
            <li>Planks and side planks, 20–30 seconds.</li>
            <li>Slow single-leg squats to a chair, and stair step-ups.</li>
            <li>Small two-foot and one-foot hops, holding each landing.</li>
            <li>Lateral skater jumps, sticking each landing.</li>
            <li>Knee-to-wall ankle rocks and deep squat holds.</li>
          </ul>
        </article>
        <article class="off-ice-card">
          <p class="kicker">U13</p>
          <h3>15–20 minutes, 3 times a week</h3>
          <p>Keep the U11 base, then add a little more control and a few short sprints.</p>
          <ul>
            <li>3-second slow single-leg chair squats.</li>
            <li>Multi-direction lunges and split squats.</li>
            <li>Lateral bounds for distance, landing quietly.</li>
            <li>Quick-feet line or ladder hops.</li>
            <li>Short 5–10 m sprints with full recovery.</li>
            <li>Shoulder-tap planks and dead bugs.</li>
          </ul>
        </article>
      </div>
    </section>

    <section aria-labelledby="weekly-plan">
      <h2 id="weekly-plan">A simple weekly plan</h2>
      <article class="week-card">
        <ul>
          <li>1–2 short technique-focused skating sessions, for example 30 minutes in a small group.</li>
          <li>2–3 short off-ice sessions, 10–20 minutes, matching the age list above.</li>
          <li>Other sports or free play on the other days.</li>
          <li>1–2 full rest days, with no extra skating homework.</li>
        </ul>
        <p>Quality beats volume. One clear correction is worth more than a long, tired session.</p>
      </article>
    </section>

    <section aria-labelledby="film-it">
      <h2 id="film-it">Film it: a 60-second video check</h2>
      <article class="film-card">
        <p>Every few weeks, shoot one short clip from the side. A phone is enough. Paul Matheson treats video as essential feedback, and Dawn Braid is known for reviewing skating on an iPad with players so they can see posture and stride for themselves.</p>
        <ul>
          <li>Stand at the side of the ice, or at the side of a hallway for off-ice balance, so you can see the whole body.</li>
          <li>Ask for a few easy strides, a glide, and a stop. Keep it under a minute.</li>
          <li>Watch together: is the head up, the chest tall, and the stride finishing, or is the player folded over and rushed?</li>
          <li>Pick one thing to work on until the next clip. Do not try to fix everything at once.</li>
        </ul>
      </article>
    </section>

    <section aria-labelledby="go-deeper">
      <h2 id="go-deeper">Go deeper: lessons from Paul Matheson</h2>
      <article class="deep-card">
        <p>Paul Matheson has coached skating for more than 25 years, including time with the Toronto Maple Leafs. His message for young players is simple: start at the top, train one leg at a time, and value stops, starts, turns, and backwards skating over straight-line speed. Slow and controlled beats busy.</p>
        <p>This guide stays short on purpose. The full parent-friendly summary lives on its own page, with videos and matching drills.</p>
        <p><a class="btn primary" href="{matheson_href}">Read the Paul Matheson skating lessons</a></p>
      </article>
    </section>

    <section aria-labelledby="all-drills">
      <h2 id="all-drills">All skating drills</h2>
      <p>{skating_count} drills in the library are tagged Skating. Open a card for the diagram and steps, or add it to a practice plan.</p>
      <div class="grid">
{cards}
      </div>
    </section>

    <section aria-labelledby="credits">
      <h2 id="credits">Credits and sources</h2>
      <article class="credit-card">
        <p>The coaching ideas on this page are credited to Paul Matheson, Barb Underhill, Laura Stamm, Besa Tsintsadze, Dawn Braid, and Tracy Tutton. The age path also follows the long-term player development ideas in Hockey Canada’s development model and USA Hockey’s American Development Model (ADM). The off-ice lists follow NSCA youth training principles: bodyweight first, good form, short sessions, and stopping if anything hurts.</p>
        <p>This page is a plain-language guide for families. It is not a transcript of any coach’s clinic, and it is not medical advice.</p>
      </article>
    </section>
  </main>"""
    extra_head = social_block(
        title,
        summary,
        f"{SITE_ORIGIN}/media/one-foot-glides/one-foot-glides.png",
        "Hockey drill diagram",
        f"{SITE_ORIGIN}/skating/",
    ).replace("<!--practice-social-->\n", "").replace("\n<!--/practice-social-->", "") + "\n"
    out = ROOT / "skating"
    out.mkdir(parents=True, exist_ok=True)
    (out / "index.html").write_text(
        page_shell(title + " · Hockey Skills & Drills", prefix, body, page="skating", extra_head=extra_head),
        encoding="utf-8",
    )
    write_skating_checklist()


def checklist_items(items: list[str]) -> str:
    return "\n".join(f"          <li><span class=\"box\" aria-hidden=\"true\">☐</span> {esc(item)}</li>" for item in items)


def write_skating_checklist() -> None:
    prefix = "../../"
    title = "U9–U13 Skating Parent Checklist"
    summary = (
        "A one-page printable checklist for parents: five quick skating checks, "
        "plus U9, U11, and U13 from-the-stands notes."
    )
    body = f"""  <main id="content" class="wrap skating-checklist-page">
    <p class="checklist-toolbar">
      <a class="btn" href="../">Back to the skating guide</a>
      <button class="btn primary" type="button" data-print-page>Print</button>
    </p>
    <article class="checklist-sheet">
      <header class="checklist-head">
        <p class="kicker">For parents and families</p>
        <h1>{esc(title)}</h1>
        <p>Pick one game or practice. Check what you see from the stands. Ages overlap, so use the stage that matches your player.</p>
        <p class="checklist-meta"><span>Player ______________________</span> <span>Date ______________</span></p>
      </header>
      <section>
        <h2>Five quick checks</h2>
        <ul class="checklist-boxes">
{checklist_items([
        "Looks tall and balanced, not folded over the ice.",
        "Snow flies on stops to both sides.",
        "Skates backwards without wobbling or looking down the whole way.",
        "First three steps are quick and low, not slow and upright.",
        "Keeps the head up while carrying the puck.",
    ])}
        </ul>
      </section>
      <section>
        <h2>U9 — Balance and edges <span class="checklist-age">Ages 7–8</span></h2>
        <ul class="checklist-boxes">
{checklist_items([
        "Head up more often than looking at the ice.",
        "Can glide a few steps on one foot without putting the other skate down right away.",
        "Starts to stop with a scrape, even if only one side works well.",
        "Tries skating backwards in a straight line.",
    ])}
        </ul>
        <p class="ready"><strong>Ready for the next stage when…</strong> your player can glide on each foot, stop on both sides without falling, and skate backwards with the head up.</p>
      </section>
      <section>
        <h2>U11 — Starts, stops, turns, and pivots <span class="checklist-age">Ages 9–10</span></h2>
        <ul class="checklist-boxes">
{checklist_items([
        "Stops throw snow, and the player can leave again quickly.",
        "Turns stay tight around a dot or a cone instead of swinging wide.",
        "Pivots from forwards to backwards happen without a full stop.",
        "Crossovers show up on a circle, even if they are still uneven.",
    ])}
        </ul>
        <p class="ready"><strong>Ready for the next stage when…</strong> your player can stop both ways, restart quickly, turn tightly, and pivot without losing balance, including with a puck on the stick.</p>
      </section>
      <section>
        <h2>U13 — Speed with the puck, under pressure <span class="checklist-age">Ages 11–12</span></h2>
        <ul class="checklist-boxes">
{checklist_items([
        "Carries the puck at speed without staring at it the whole way.",
        "Protects the puck on a turn or along the boards.",
        "Can skate backwards, pivot, and still make a pass.",
        "Joins a rush or a small-area game without the feet falling apart.",
        "Can open the hips into a 10-and-2 heel-to-heel glide, sell a cut, and explode into open ice.",
    ])}
        </ul>
        <p class="ready"><strong>Ready for the next stage when…</strong> your player can skate, carry, stop, and change direction in traffic while still looking like the same tall, balanced skater from earlier stages.</p>
      </section>
      <p class="checklist-foot">From the U9–U13 Skating Guide at hockey.derekbraid.com/skating/</p>
    </article>
  </main>"""
    extra_head = social_block(
        title,
        summary,
        f"{SITE_ORIGIN}/media/one-foot-glides/one-foot-glides.png",
        "Hockey drill diagram",
        f"{SITE_ORIGIN}/skating/checklist/",
    ).replace("<!--practice-social-->\n", "").replace("\n<!--/practice-social-->", "") + "\n"
    out = ROOT / "skating" / "checklist"
    out.mkdir(parents=True, exist_ok=True)
    (out / "index.html").write_text(
        page_shell(title + " · Hockey Skills & Drills", prefix, body, page="skating", extra_head=extra_head),
        encoding="utf-8",
    )


def write_posts(data: dict) -> None:
    posts = load_posts()
    by_slug = {drill["slug"]: drill for drill in data["drills"]}
    base = ROOT / "posts"
    if base.exists():
        shutil.rmtree(base)
    if not posts:
        return
    base.mkdir()
    cards = []
    for post in posts:
        slug = post["slug"]
        # Root-relative. A directory-relative "{slug}/" resolves to /{slug}/
        # when the index is opened at /posts (no trailing slash, HTTP 200).
        # js/site.js moves these back under a /hockey-skills-and-drills/ prefix
        # when the page itself was loaded from that prefix.
        post_href = f"/posts/{slug}/"
        cards.append(f"""      <article class="post-card">
        <p class="kicker">{esc(post_date_label(post["date"]))}</p>
        <h2><a href="{post_href}">{esc(post["title"])}</a></h2>
        <p>{esc(post["summary"])}</p>
        <p><a class="btn" href="{post_href}">Read the post</a></p>
      </article>""")
    index_body = f"""  <main id="content" class="wrap-read posts-page">
    <header class="drill-head">
      <p class="kicker">Hockey Skills &amp; Drills</p>
      <h1>Posts</h1>
      <p class="lede">Short reads for players and families, each linked to drills you can run.</p>
    </header>
{chr(10).join(cards)}
  </main>"""
    (base / "index.html").write_text(
        page_shell("Posts · Hockey Skills & Drills", "../", index_body, page="posts"), encoding="utf-8"
    )
    for post in posts:
        slug = post["slug"]
        src = post["source"]
        parts = []
        for section in post["sections"]:
            parts.extend(render_post_block(section, by_slug, slug, "h2"))
            for sub in section.get("subsections") or []:
                parts.extend(render_post_block(sub, by_slug, slug, "h3"))
        notes = post.get("drillNotes") or {}
        drill_cards = []
        for dslug in post_drill_slugs(post):
            drill = by_slug[dslug]
            note = notes.get(dslug) or drill["subtitle"]
            drill_cards.append(f"""      <li class="post-drill">
        <a class="post-drill-media" href="../../drills/{dslug}/"><img src="../../media/{dslug}/{dslug}.png" alt="" loading="lazy"></a>
        <div>
          <h3><a href="../../drills/{dslug}/">{esc(drill["title"])}</a></h3>
          <p>{esc(note)}</p>
        </div>
      </li>""")
        tldr = "\n".join(f"      <li>{esc(item)}</li>" for item in post.get("tldr") or [])
        intro = "\n".join(f"    <p>{esc(para)}</p>" for para in post["intro"])
        body = f"""  <main id="content" class="wrap-read legal-page post-page">
    <header class="drill-head">
      <p class="kicker">{esc(post_date_label(post["date"]))}</p>
      <h1>{esc(post["title"])}</h1>
    </header>
    <aside class="post-source">
      <p><strong>Source:</strong> <a href="{esc(src["url"])}" rel="noopener">{esc(src["title"])}</a>, {esc(src["channel"])} on YouTube. The ideas are Paul Matheson's. This post is a summary in our own words, not a transcript.</p>
      <p><a class="btn" href="{esc(src["url"])}" rel="noopener">Watch the full conversation</a></p>
    </aside>
{intro}
    <div class="post-tldr">
      <h2>The short version</h2>
      <ul>
{tldr}
      </ul>
    </div>
{chr(10).join(parts)}
    <h2>Drills that put this into practice</h2>
    <p>{esc(post["ending"])}</p>
    <ul class="post-drill-list">
{chr(10).join(drill_cards)}
    </ul>
    <p><a href="/posts/">All posts</a></p>
  </main>"""
        page_dir = base / slug
        page_dir.mkdir()
        social = social_block(
            post["title"],
            post["summary"],
            f"{SITE_ORIGIN}/media/{post_drill_slugs(post)[0]}/{post_drill_slugs(post)[0]}.png",
            "Hockey drill diagram",
            f"{SITE_ORIGIN}/posts/{slug}/",
        )
        extra_head = social.replace("<!--practice-social-->\n", "").replace("\n<!--/practice-social-->", "") + "\n"
        if any(section.get("clip") for section in post["sections"]):
            extra_head += CLIP_STYLE
        if post_has_videos(post):
            extra_head += POST_VIDEO_STYLE
        (page_dir / "index.html").write_text(
            page_shell(post["title"] + " · Hockey Skills & Drills", "../../", body, page="posts", extra_head=extra_head),
            encoding="utf-8",
        )


def write_feedback() -> None:
    body = """  <main id="content" class="wrap-read feedback-page">
    <header class="drill-head">
      <p class="kicker">Hockey Skills &amp; Drills</p>
      <h1>Request a drill or send feedback</h1>
      <p class="lede">Tell us what would help your practices. If you leave an email, we can reply. Notes are not published on the site.</p>
    </header>
    <form id="feedback-form">
      <div class="hp" aria-hidden="true">
        <label for="feedback-website">Website
          <input id="feedback-website" name="website" type="text" tabindex="-1" autocomplete="off">
        </label>
      </div>
      <label class="plan-title-label" for="feedback-kind">Type
        <select id="feedback-kind" name="kind" required>
          <option value="drill">Request a drill</option>
          <option value="feedback">Feedback</option>
          <option value="bug">Bug</option>
        </select>
      </label>
      <label class="plan-title-label" for="feedback-message">Message
        <textarea id="feedback-message" name="message" required maxlength="2000" rows="8" placeholder="What should we add or fix?"></textarea>
      </label>
      <label class="plan-title-label" for="feedback-email">Email (optional)
        <input id="feedback-email" name="email" type="email" autocomplete="email" inputmode="email" maxlength="254" placeholder="you@example.com">
      </label>
      <label class="plan-title-label" for="feedback-age">Age group (optional)
        <select id="feedback-age" name="age_group">
          <option value="">No age group</option>
          <option value="U7">U7</option>
          <option value="U9">U9</option>
          <option value="U11">U11</option>
          <option value="U13">U13</option>
          <option value="U15">U15</option>
          <option value="U18">U18</option>
          <option value="Junior">Junior</option>
          <option value="Adult">Adult</option>
          <option value="Other">Other</option>
        </select>
      </label>
      <div class="plan-actions">
        <button class="btn primary" type="submit">Send</button>
      </div>
      <p class="plan-status" id="feedback-status" role="status"></p>
    </form>
    <div id="feedback-done" hidden>
      <p>Thanks. Your note was sent.</p>
      <p><a href="../">Back to the drills</a></p>
    </div>
  </main>
"""
    out = ROOT / "feedback"
    out.mkdir(parents=True, exist_ok=True)
    title = "Request a drill or send feedback · Hockey Skills & Drills"
    (out / "index.html").write_text(page_shell(title, "../", body, page="feedback"), encoding="utf-8")


def write_legal() -> None:
    pages = (
        ("privacy", "Privacy policy · Hockey Skills & Drills", PRIVACY_BODY),
        ("terms", "Terms of use · Hockey Skills & Drills", TERMS_BODY),
    )
    for name, title, body in pages:
        out = ROOT / name
        out.mkdir(parents=True, exist_ok=True)
        (out / "index.html").write_text(page_shell(title, "../", body, page=name), encoding="utf-8")


def local_targets(text: str) -> list[str]:
    targets = []
    for href, md in LINK_RE.findall(text):
        url = href or md
        if not url or url.startswith(("http://", "https://", "mailto:", "#", "/_vercel/")):
            continue
        targets.append(url.split("#", 1)[0].split("?", 1)[0])
    return targets


def check_output(drills: list[dict]) -> None:
    by_slug = {drill["slug"]: drill for drill in drills}
    files = [
        ROOT / "index.html",
        ROOT / "README.md",
        ROOT / "plan" / "index.html",
        ROOT / "practice" / "index.html",
        ROOT / "plans" / "index.html",
        ROOT / "account" / "index.html",
        ROOT / "privacy" / "index.html",
        ROOT / "terms" / "index.html",
        ROOT / "feedback" / "index.html",
        ROOT / "skating" / "index.html",
        ROOT / "skating" / "checklist" / "index.html",
    ]
    for post_page in sorted((ROOT / "posts").glob("**/index.html")):
        files.append(post_page)
    for drill in drills:
        files.append(ROOT / "drills" / f"{drill['slug']}.md")
        files.append(ROOT / "drills" / drill["slug"] / "index.html")
    extensions = nested_extensions(drills)
    for parent_slug, tactic_slug in extensions:
        files.append(ROOT / "drills" / parent_slug / "tactics" / tactic_slug / "index.html")
    missing = []
    for path in files:
        text = path.read_text(encoding="utf-8")
        for url in local_targets(text):
            # Root-relative links (used by posts so /posts and /posts/ agree)
            # are resolved from the site root. Every other link is relative to
            # the file, which is what keeps a /hockey-skills-and-drills/ prefix working.
            if url.startswith("/"):
                target = (ROOT / url.lstrip("/")).resolve()
                if ROOT != target and ROOT not in target.parents:
                    missing.append(f"{path.relative_to(ROOT)} -> {url}")
                    continue
            else:
                target = (path.parent / url).resolve()
            if target.is_dir():
                target = target / "index.html"
            if not target.is_file():
                missing.append(f"{path.relative_to(ROOT)} -> {url}")
    if missing:
        raise SystemExit("Broken relative links:\n" + "\n".join(missing))

    for drill in drills:
        page = (ROOT / "drills" / drill["slug"] / "index.html").read_text(encoding="utf-8")
        slug = drill["slug"]
        poster = f"../../media/{slug}/{slug}.png"
        anim = f"../../media/{slug}/{slug}-anim.html"
        width, height = anim_size(anim_path(slug))
        if poster not in page:
            raise SystemExit(f"{slug} page is missing the PNG")
        if f'src="{anim}"' not in page or 'class="drill-anim"' not in page:
            raise SystemExit(f"{slug} page is missing the HTML animation")
        if f"aspect-ratio: {css_num(width)} / {css_num(height)}" not in page:
            raise SystemExit(f"{slug} page is missing the animation aspect ratio")
        if f'href="{anim}">Open full screen</a>' not in page:
            raise SystemExit(f"{slug} page is missing the full-screen animation link")
        if f'data-plan-slug="{slug}"' not in page or 'href="../../plan/"' not in page:
            raise SystemExit(f"{slug} page is missing the practice plan controls")
        allowed_mp4 = clip_mp4_names(drill)
        if has_legacy_animation_media(page, allowed_mp4):
            raise SystemExit(f"{slug} page still links a GIF or MP4")
        assert_clip_page(drill, page)
        url = drill.get("excalidrawUrl")
        if url and url not in page:
            raise SystemExit(f"{slug} is missing its Excalidraw link")
        if not url and "excalidraw.com/#json" in page:
            raise SystemExit(f"{slug} should not link a public Excalidraw share")
        note = (ROOT / "drills" / f"{slug}.md").read_text(encoding="utf-8")
        if f"../media/{slug}/{slug}.png" not in note:
            raise SystemExit(f"{slug} markdown is missing the PNG")
        if f"../media/{slug}/{slug}-anim.html" not in note:
            raise SystemExit(f"{slug} markdown is missing the animation link")
        if has_legacy_animation_media(note, allowed_mp4):
            raise SystemExit(f"{slug} markdown still links a GIF or MP4")
        assert_clip_markdown(drill, note)
        for tactic in drill.get("builds_toward") or []:
            href = f'href="tactics/{tactic}/"'
            if href not in page or "Builds toward" not in page:
                raise SystemExit(f"{slug} page is missing the nested Builds toward link for {tactic}")
            if f"[{by_slug[tactic]['title']}]({tactic}.md)" not in note or "Builds toward" not in note:
                raise SystemExit(f"{slug} markdown is missing Builds toward for {tactic}")
        incoming = [other["slug"] for other in drills if slug in (other.get("builds_toward") or [])]
        if incoming:
            if "Building blocks" not in page:
                raise SystemExit(f"{slug} page is missing Building blocks")
            for other in incoming:
                if f'href="../../drills/{other}/"' not in page:
                    raise SystemExit(f"{slug} page is missing a Building blocks link to {other}")
    for parent_slug, tactic_slug in extensions:
        page_path = ROOT / "drills" / parent_slug / "tactics" / tactic_slug / "index.html"
        page = page_path.read_text(encoding="utf-8")
        parent = by_slug[parent_slug]
        tactic = by_slug[tactic_slug]
        canonical = f'{SITE_ORIGIN}/drills/{tactic_slug}/'
        if f'rel="canonical" href="{canonical}"' not in page:
            raise SystemExit(f"{page_path.relative_to(ROOT)} is missing the canonical link")
        if f'href="../../../../drills/{parent_slug}/">{esc(parent["title"])}</a>' not in page:
            raise SystemExit(f"{page_path.relative_to(ROOT)} is missing the parent breadcrumb")
        if f"Tactic: {tactic['title']}" not in page:
            raise SystemExit(f"{page_path.relative_to(ROOT)} is missing the tactic breadcrumb")
        if f'src="../../../../{anim_rel(tactic_slug)}"' not in page:
            raise SystemExit(f"{page_path.relative_to(ROOT)} is missing the prefixed animation")
        if tactic.get("tacticsViews"):
            if 'data-view="game"' not in page or f'data-game-src="../../../../{game_anim_rel(tactic_slug)}"' not in page:
                raise SystemExit(f"{page_path.relative_to(ROOT)} is missing the 5v5 game view")
        if "index.html" in page:
            raise SystemExit(f"{page_path.relative_to(ROOT)} still links index.html")
    home = (ROOT / "index.html").read_text(encoding="utf-8")
    readme = (ROOT / "README.md").read_text(encoding="utf-8")
    for label, text in (("home page", home), ("README", readme)):
        if has_legacy_animation_media(text):
            raise SystemExit(f"{label} still links a GIF or MP4")
    if "Fork or star" in home or "Add a drill" in home:
        raise SystemExit("home page should stay read-only")
    if 'href="plan/"' not in home or "data-plan-count" not in home:
        raise SystemExit("home page is missing the plan link")
    if 'href="skating/"' not in home or "U9–U13 Skating Guide" not in home:
        raise SystemExit("home page is missing the skating guide link")
    skating_page = (ROOT / "skating" / "index.html").read_text(encoding="utf-8")
    for marker in (
        'id="u9"',
        'id="u11"',
        'id="u13"',
        'id="off-ice"',
        'id="all-drills"',
        'href="../posts/paul-matheson-skating-lessons/#stops-starts-and-turns-what-to-look-for"',
        "Print checklist",
        'href="checklist/"',
        "10-and-2",
        "Paul Matheson",
        "Barb Underhill",
        "Laura Stamm",
        "Besa Tsintsadze",
        "Dawn Braid",
        "Tracy Tutton",
        "Hockey Canada",
        "USA Hockey",
        "NSCA",
    ):
        if marker not in skating_page:
            raise SystemExit(f"skating page is missing {marker}")
    for stage, pairs in SKATING_GUIDE_DRILLS.items():
        for slug, _note in pairs:
            if f'href="../drills/{slug}/"' not in skating_page:
                raise SystemExit(f"skating page is missing the {stage} drill link for {slug}")
    for drill in drills:
        if "skating" in drill["tags"] and f'data-plan-slug="{drill["slug"]}"' not in skating_page:
            raise SystemExit(f"skating page is missing the skating drill card for {drill['slug']}")
    checklist_page = (ROOT / "skating" / "checklist" / "index.html").read_text(encoding="utf-8")
    for marker in (
        "U9–U13 Skating Parent Checklist",
        "Five quick checks",
        "Ready for the next stage when",
        "☐",
        'href="../"',
        "data-print-page",
        "10-and-2",
    ):
        if marker not in checklist_page:
            raise SystemExit(f"skating checklist is missing {marker}")
    if not re.search(
        r'data-filter="all"[^>]*>All</button>\s*'
        r'<button class="filter" type="button" data-filter="tactics"',
        home,
    ):
        raise SystemExit("home page should show the Tactics filter right after All")
    for drill in drills:
        if f'data-plan-slug="{drill["slug"]}"' not in home:
            raise SystemExit(f"home page is missing Add to plan for {drill['slug']}")
        if f'data-added="{drill["added"]}"' not in home:
            raise SystemExit(f"home page is missing the added date for {drill['slug']}")
    if 'data-sort="default"' not in home or 'data-sort="recent"' not in home:
        raise SystemExit("home page is missing the sort control")
    plan_text = (ROOT / "plan" / "index.html").read_text(encoding="utf-8")
    match = re.search(
        r'<script type="application/json" id="drill-catalog">(.*?)</script>',
        plan_text,
    )
    if not match:
        raise SystemExit("plan page is missing the drill catalog")
    catalog = json.loads(match.group(1))
    if [item["slug"] for item in catalog] != [drill["slug"] for drill in drills]:
        raise SystemExit("plan catalog slugs do not match drills.json")
    for item in catalog:
        if not item.get("points"):
            raise SystemExit(f"plan catalog is missing coaching points for {item['slug']}")
        if not item.get("anim"):
            raise SystemExit(f"plan catalog is missing the animation for {item['slug']}")
        png = (ROOT / "plan" / item["png"]).resolve()
        anim = (ROOT / "plan" / item["anim"]).resolve()
        page = (ROOT / "plan" / item["page"]).resolve()
        if page.is_dir():
            page = page / "index.html"
        if not png.is_file() or not anim.is_file() or not page.is_file():
            raise SystemExit(f"plan catalog has a missing file for {item['slug']}")
    if "Fork or star" in plan_text or "Add a drill" in plan_text:
        raise SystemExit("plan page should stay read-only")
    if 'id="plan-save" hidden' not in plan_text or 'id="plan-notes"' not in plan_text:
        raise SystemExit("plan page is missing the hidden save controls")
    if "data-account-slot hidden" not in home:
        raise SystemExit("home page should hide account controls until the API is available")
    if re.search(r">(Sign in|My plans)<", home):
        raise SystemExit("home page should not show account controls until the API is available")
    plans_page = (ROOT / "plans" / "index.html").read_text(encoding="utf-8")
    if "Fork or star" in plans_page or "Add a drill" in plans_page:
        raise SystemExit("plans page should stay read-only")
    if 'href="../plan/">New plan</a>' not in plans_page or 'id="plans-list"' not in plans_page:
        raise SystemExit("plans page is missing the list or the new-plan link")
    if 'id="plans-out" hidden' not in plans_page or "data-account-slot hidden" not in plans_page:
        raise SystemExit("plans page should hide sign-in until the API is available")
    account = (ROOT / "account" / "index.html").read_text(encoding="utf-8")
    if "Fork or star" in account or "Add a drill" in account:
        raise SystemExit("account page should stay read-only")
    if 'id="account-out" hidden' not in account or "data-account-slot hidden" not in account:
        raise SystemExit("account page should hide sign-in until the API is available")
    if "Privacy" not in account or 'id="account-delete"' not in account:
        raise SystemExit("account page is missing the privacy note or delete button")
    practice = (ROOT / "practice" / "index.html").read_text(encoding="utf-8")
    if 'id="practice-qr"' not in practice or 'id="practice-list"' not in practice:
        raise SystemExit("practice page is missing the QR button or the drill list")
    if 'href="../plan/"' not in practice or "Build your own plan free" not in practice:
        raise SystemExit("practice page is missing the plan builder call to action")
    if "<!--practice-social-->" not in practice or 'property="og:image"' not in practice:
        raise SystemExit("practice page is missing social preview tags")
    if 'src="../js/qrcode.js' not in practice:
        raise SystemExit("practice page is missing the QR code library")
    shell = (ROOT / "practice" / "shell.html").read_text(encoding="utf-8")
    if shell != practice:
        raise SystemExit("practice shell is out of date")
    html_pages = [
        ROOT / "index.html",
        ROOT / "plan" / "index.html",
        ROOT / "practice" / "index.html",
        ROOT / "practice" / "shell.html",
        ROOT / "plans" / "index.html",
        ROOT / "account" / "index.html",
        ROOT / "privacy" / "index.html",
        ROOT / "terms" / "index.html",
        ROOT / "feedback" / "index.html",
        ROOT / "skating" / "index.html",
        ROOT / "skating" / "checklist" / "index.html",
    ]
    html_pages.extend(sorted((ROOT / "posts").glob("**/index.html")))
    html_pages.extend(ROOT / "drills" / drill["slug"] / "index.html" for drill in drills)
    html_pages.extend(
        ROOT / "drills" / parent_slug / "tactics" / tactic_slug / "index.html"
        for parent_slug, tactic_slug in extensions
    )
    for html_path in html_pages:
        text = html_path.read_text(encoding="utf-8")
        if "index.html" in text:
            raise SystemExit(f"{html_path.relative_to(ROOT)} still links index.html")
        if 's.src = "/_vercel/insights/script.js"' not in text:
            raise SystemExit(f"{html_path.relative_to(ROOT)} is missing the Vercel Web Analytics script")
        if "/admin" in text:
            raise SystemExit(f"{html_path.relative_to(ROOT)} should not link the admin page")
        if "/stats/" in text or "/stats?" in text:
            raise SystemExit(f"{html_path.relative_to(ROOT)} should not link private stats")
        if 'feedback/">Feedback</a>' not in text or 'privacy/">Privacy</a>' not in text or 'terms/">Terms</a>' not in text:
            raise SystemExit(f"{html_path.relative_to(ROOT)} is missing the Feedback, Privacy, and Terms footer links")
        if 'class="skating-nav"' not in text or ">Skating</a>" not in text:
            raise SystemExit(f"{html_path.relative_to(ROOT)} is missing the Skating nav link")
        if "Fork or star" in text or "github.com" in text.lower():
            raise SystemExit(f"{html_path.relative_to(ROOT)} should not link GitHub or offer edits")
    assert_post_clips({drill["slug"]: drill for drill in drills})
    assert_post_videos()


def assert_clip_page(drill: dict, page: str) -> None:
    clip = drill.get("clip")
    slug = drill["slug"]
    if not clip:
        return
    src = f"../../media/{slug}/{clip['file']}"
    poster = f"../../media/{slug}/{clip['poster']}"
    required = (
        f'<h2 id="clip-heading">{esc(clip["heading"])}</h2>',
        f'src="{src}"',
        f'poster="{poster}"',
        "controls",
        "playsinline",
        'preload="metadata"',
        esc(clip["caption"]),
    )
    missing = [snippet for snippet in required if snippet not in page]
    if missing or "<video" not in page:
        raise SystemExit(f"{slug} page is missing its video clip")
    if re.search(r"<video\b[^>]*\bautoplay\b", page):
        raise SystemExit(f"{slug} clip must not autoplay")
    if clip.get("source") and esc(clip["source"]) not in page:
        raise SystemExit(f"{slug} page is missing the clip source link")
    if clip.get("sourceLabel") and clip["sourceLabel"] not in page:
        raise SystemExit(f"{slug} page is missing the clip source label")


def assert_clip_markdown(drill: dict, note: str) -> None:
    clip = drill.get("clip")
    if not clip:
        return
    slug = drill["slug"]
    if f"## {clip['heading']}" not in note or clip["caption"] not in note:
        raise SystemExit(f"{slug} markdown is missing the video clip")
    if f"../media/{slug}/{clip['file']}" not in note:
        raise SystemExit(f"{slug} markdown is missing the clip file")
    if clip.get("source") and clip["source"] not in note:
        raise SystemExit(f"{slug} markdown is missing the clip source link")
    if clip.get("sourceLabel") and f"[{clip['sourceLabel']}]" not in note:
        raise SystemExit(f"{slug} markdown is missing the clip source label")


def assert_post_clips(by_slug: dict[str, dict]) -> None:
    for post in load_posts():
        page_path = ROOT / "posts" / post["slug"] / "index.html"
        page = page_path.read_text(encoding="utf-8")
        needs_style = False
        for section in post["sections"]:
            drill = section_clip_drill(section, by_slug, post["slug"])
            if not drill:
                continue
            needs_style = True
            heading = f'<h2 id="{esc(heading_id(section["h"]))}">{esc(section["h"])}</h2>'
            start = page.find(heading)
            next_heading = page.find("<h2>", start + len(heading)) if start >= 0 else -1
            region = page[start:next_heading if next_heading >= 0 else len(page)]
            figure = post_clip_figure(drill)
            fig_at = region.find(figure)
            label = f"{post['slug']} section {section.get('h', '')!r}"
            if start < 0 or fig_at < 0:
                raise SystemExit(f"{label} is missing its video clip")
            for para in section.get("p") or []:
                rendered = f"<p>{post_html(para, by_slug)}</p>"
                if region.find(rendered) < 0 or region.find(rendered) > fig_at:
                    raise SystemExit(f"{label} clip must follow the section text")
            if section.get("drills"):
                try_at = region.find('class="post-drills"')
                if try_at < 0 or try_at > fig_at:
                    raise SystemExit(f"{label} clip must follow the drill links")
            if re.search(r"<video\b[^>]*\bautoplay\b", region):
                raise SystemExit(f"{label} clip must not autoplay")
            source = drill["clip"].get("source")
            if source and (source in region or esc(source) in region):
                raise SystemExit(f"{label} should link the drill, not repeat the clip source")
        if needs_style and CLIP_STYLE not in page:
            raise SystemExit(f"{post['slug']} is missing the clip player style")


def assert_post_videos() -> None:
    for post in load_posts():
        page_path = ROOT / "posts" / post["slug"] / "index.html"
        page = page_path.read_text(encoding="utf-8")
        videos = []
        blocks = []
        for section in post["sections"]:
            blocks.append(section)
            blocks.extend(section.get("subsections") or [])
        for block in blocks:
            videos.extend(block.get("videos") or [])
            for slug in block.get("drills") or []:
                href = f'href="../../drills/{slug}/"'
                if href not in page:
                    raise SystemExit(f"{post['slug']} is missing the drill link for {slug}")
        if not videos:
            if "youtube-nocookie.com" in page:
                raise SystemExit(f"{post['slug']} embeds YouTube without a video entry")
            continue
        if POST_VIDEO_STYLE not in page:
            raise SystemExit(f"{post['slug']} is missing the video embed style")
        for video in videos:
            src, watch, plain = post_video_urls(video, post["slug"])
            iframe = f'src="{esc(src)}" title="{esc(plain)}" loading="lazy"'
            if iframe not in page:
                raise SystemExit(f"{post['slug']} is missing the embed for {plain}")
            fallback = f'href="{esc(watch)}"'
            if fallback not in page:
                raise SystemExit(f"{post['slug']} is missing the fallback link for {plain}")


def publish_site(library: list[dict] | None = None) -> None:
    if SITE.exists():
        shutil.rmtree(SITE)
    SITE.mkdir()
    for name in ("css", "js", "media"):
        shutil.copytree(ROOT / name, SITE / name)
    for name in ("favicon.svg", "robots.txt", ".nojekyll"):
        source = ROOT / name
        if source.is_file():
            shutil.copy2(source, SITE / name)
    shutil.copy2(ROOT / "index.html", SITE / "index.html")
    for name in ("plan", "practice", "plans", "account", "privacy", "terms", "feedback", "posts", "skating"):
        shutil.copytree(ROOT / name, SITE / name)
    drills = SITE / "drills"
    drills.mkdir()
    for entry in (ROOT / "drills").iterdir():
        page = entry / "index.html"
        if entry.is_dir() and page.is_file():
            dest = drills / entry.name
            dest.mkdir()
            shutil.copy2(page, dest / "index.html")
            tactics_src = entry / "tactics"
            if tactics_src.is_dir():
                for tactic_dir in tactics_src.iterdir():
                    tactic_page = tactic_dir / "index.html"
                    if tactic_dir.is_dir() and tactic_page.is_file():
                        dest_t = dest / "tactics" / tactic_dir.name
                        dest_t.mkdir(parents=True)
                        shutil.copy2(tactic_page, dest_t / "index.html")
    banned_names = {
        "package.json",
        "package-lock.json",
        "tsconfig.json",
        "vercel.json",
        "drills.json",
        ".env",
        ".env.example",
        ".env.local",
        "README.md",
        "SETUP-VERCEL.md",
        "ADDING-A-DRILL.md",
        ".gitignore",
    }
    banned_dirs = {"lib", "db", "scripts", "api", "node_modules", ".git"}
    for path in SITE.rglob("*"):
        relative = path.relative_to(SITE)
        if path.name in banned_names or relative.parts[:1] and relative.parts[0] in banned_dirs:
            raise SystemExit(f"public/ must not contain {relative}")
        if path.suffix.lower() in {".md", ".ts", ".py", ".sql", ".mjs"}:
            raise SystemExit(f"public/ must not contain {relative}")
    required = [
        SITE / "index.html",
        SITE / "plan" / "index.html",
        SITE / "practice" / "index.html",
        SITE / "practice" / "shell.html",
        SITE / "js" / "qrcode.js",
        SITE / "plans" / "index.html",
        SITE / "account" / "index.html",
        SITE / "privacy" / "index.html",
        SITE / "terms" / "index.html",
        SITE / "feedback" / "index.html",
        SITE / "skating" / "index.html",
        SITE / "skating" / "checklist" / "index.html",
        SITE / "js" / "site.js",
        SITE / "js" / "lineups.js",
        SITE / "css" / "lineups.css",
        SITE / "css" / "styles.css",
        SITE / "media" / "fonts" / "Virgil.woff2",
        SITE / "media" / "cone-weave" / "cone-weave-anim.html",
        SITE / "drills" / "cone-weave" / "index.html",
        SITE / "drills" / "d-to-wall-breakout" / "tactics" / "zone-exit-reverse" / "index.html",
    ]
    for drill in library or []:
        clip = drill.get("clip")
        if not clip:
            continue
        for name in (clip["file"], clip["poster"]):
            path = SITE / "media" / drill["slug"] / name
            if not path.is_file() or path.stat().st_size <= 0:
                raise SystemExit(f"public/ is missing {path.relative_to(SITE)}")
            required.append(path)
        page_path = SITE / "drills" / drill["slug"] / "index.html"
        required.append(page_path)
        if page_path.is_file():
            published = page_path.read_text(encoding="utf-8")
            if "<video" not in published or clip["file"] not in published or clip["poster"] not in published:
                raise SystemExit(f"public/ drill page is missing the clip for {drill['slug']}")
    by_slug = {drill["slug"]: drill for drill in library or []}
    for post in load_posts():
        for section in post["sections"]:
            clip_slug = section.get("clip")
            if not clip_slug:
                continue
            clip = (by_slug.get(clip_slug) or {}).get("clip") or {}
            page_path = SITE / "posts" / post["slug"] / "index.html"
            published = page_path.read_text(encoding="utf-8") if page_path.is_file() else ""
            if "<video" not in published or clip.get("file", "") not in published or clip.get("poster", "") not in published:
                raise SystemExit(f"public/ post is missing the clip for {post['slug']}")
            if re.search(r"<video\b[^>]*\bautoplay\b", published):
                raise SystemExit(f"public/ post clip must not autoplay for {post['slug']}")
    missing = [str(path.relative_to(ROOT)) for path in required if not path.is_file()]
    if missing:
        raise SystemExit("public/ is missing site files:\n" + "\n".join(missing))


def main() -> None:
    data = load()
    labels = tag_labels(data)
    by_slug = {drill["slug"]: drill for drill in data["drills"]}
    blocks_map = building_blocks_map(data["drills"])
    for path in (ROOT / "drills").glob("*/tactics"):
        if path.is_dir():
            shutil.rmtree(path)
    write_index(data, labels)
    for drill in data["drills"]:
        write_drill_html(drill, by_slug, labels, blocks_map)
        write_drill_md(drill, by_slug, labels, blocks_map)
        for tactic_slug in drill.get("builds_toward") or []:
            write_drill_html(
                by_slug[tactic_slug],
                by_slug,
                labels,
                blocks_map,
                prefix="../../../../",
                parent=drill,
            )
    write_readme(data["drills"], labels)
    write_plan(data, labels)
    write_practice(data, labels)
    write_practice_drills(data)
    write_plans()
    write_account()
    write_feedback()
    write_legal()
    write_posts(data)
    write_skating(data, labels)
    check_output(data["drills"])
    publish_site(data["drills"])
    print(f"Built {len(data['drills'])} drills")


if __name__ == "__main__":
    try:
        main()
    except BrokenPipeError:
        sys.exit(0)
