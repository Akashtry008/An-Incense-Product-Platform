import os
import uuid
import html
import smtplib
import asyncio
from datetime import datetime, timezone, timedelta
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from typing import Any, Dict, List, Optional, Tuple

from database import (
    newsletter_col,
    email_logs_col,
    settings_col,
    products_col,
    collections_col,
    blogs_col,
    coupons_col,
)


async def get_newsletter_email_config() -> Dict[str, Any]:
    """Resolve SMTP and community automation settings from MongoDB settings with env fallbacks."""
    settings_doc = await settings_col.find_one({"id": "store_settings"}) or {}

    host = (settings_doc.get("smtpHost") or os.getenv("SMTP_HOST") or "").strip()
    port = int(settings_doc.get("smtpPort") or os.getenv("SMTP_PORT") or 587)
    user = (settings_doc.get("smtpUser") or os.getenv("SMTP_USER") or "").strip()
    password = (settings_doc.get("smtpPass") or os.getenv("SMTP_PASS") or "").strip()
    from_addr = (
        settings_doc.get("smtpFrom")
        or os.getenv("SMTP_FROM")
        or user
        or settings_doc.get("contactEmail")
        or "care@vedapavitra.com"
    ).strip()
    site_url = (
        settings_doc.get("siteBaseUrl")
        or os.getenv("SITE_BASE_URL")
        or "http://localhost:3000"
    ).rstrip("/")
    brand_name = settings_doc.get("brandName") or "VedaPavitra"

    return {
        "configured": bool(host and user and password),
        "host": host,
        "port": port,
        "user": user,
        "password": password,
        "fromAddr": from_addr,
        "siteUrl": site_url,
        "brandName": brand_name,
        "weeklyDigestEnabled": settings_doc.get("weeklyDigestEnabled", True),
        "autoNotifyAdditions": settings_doc.get("autoNotifyAdditions", True),
    }


def _send_smtp_sync(
    cfg: Dict[str, Any],
    to_email: str,
    subject: str,
    html_body: str,
    text_body: str,
) -> Tuple[str, Optional[str]]:
    if not cfg.get("configured"):
        return "LOGGED_NO_SMTP", "SMTP credentials not configured yet"

    msg = MIMEMultipart("alternative")
    msg["Subject"] = subject
    msg["From"] = f"{cfg.get('brandName', 'VedaPavitra')} <{cfg['fromAddr']}>"
    msg["To"] = to_email

    msg.attach(MIMEText(text_body, "plain", "utf-8"))
    msg.attach(MIMEText(html_body, "html", "utf-8"))

    try:
        port = int(cfg.get("port", 587))
        if port == 465:
            with smtplib.SMTP_SSL(cfg["host"], port, timeout=15) as server:
                server.login(cfg["user"], cfg["password"])
                server.sendmail(cfg["fromAddr"], [to_email], msg.as_string())
        else:
            with smtplib.SMTP(cfg["host"], port, timeout=15) as server:
                server.ehlo()
                server.starttls()
                server.ehlo()
                server.login(cfg["user"], cfg["password"])
                server.sendmail(cfg["fromAddr"], [to_email], msg.as_string())
        return "SENT", None
    except Exception as exc:
        return "FAILED", str(exc)


def render_community_email_html(
    brand_name: str,
    eyebrow: str,
    headline: str,
    intro: str,
    items: Optional[List[Dict[str, Any]]] = None,
    coupon_code: Optional[str] = None,
    cta_text: str = "Explore Storefront",
    cta_url: str = "http://localhost:3000",
    unsubscribe_url: Optional[str] = None,
) -> str:
    safe_brand = html.escape(brand_name)
    safe_eyebrow = html.escape(eyebrow)
    safe_headline = html.escape(headline)
    safe_intro = html.escape(intro).replace("\n", "<br/>")

    items_html = ""
    if items:
        cards = []
        for it in items[:6]:
            t = html.escape(str(it.get("title") or ""))
            sub = html.escape(str(it.get("subtitle") or ""))
            price = html.escape(str(it.get("price") or ""))
            url = html.escape(str(it.get("url") or cta_url))
            img = html.escape(str(it.get("image") or ""))
            img_block = (
                f'<img src="{img}" alt="{t}" style="width:76px;height:76px;object-fit:cover;border-radius:10px;border:1px solid #EAE0D0;display:block;" />'
                if img
                else ""
            )
            price_block = f'<div style="color:#C5892F;font-weight:700;font-size:14px;margin-top:4px;">{price}</div>' if price else ""
            sub_block = f'<div style="color:#6E655E;font-size:12px;margin-top:3px;">{sub}</div>' if sub else ""
            cards.append(
                f"""
                <tr>
                  <td style="padding:12px;border:1px solid #EAE0D0;border-radius:12px;background:#FFFDF9;">
                    <table width="100%" cellpadding="0" cellspacing="0">
                      <tr>
                        {"<td width='88' valign='top'>" + img_block + "</td>" if img_block else ""}
                        <td valign="middle" style="padding-left:8px;">
                          <a href="{url}" style="color:#1E1915;font-weight:700;font-size:15px;text-decoration:none;">{t}</a>
                          {sub_block}
                          {price_block}
                        </td>
                        <td width="90" align="right" valign="middle">
                          <a href="{url}" style="display:inline-block;padding:7px 14px;background:#C5892F;color:#FFFFFF;font-size:12px;font-weight:600;border-radius:999px;text-decoration:none;">View</a>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
                <tr><td height="10"></td></tr>
                """
            )
        items_html = f'<table width="100%" cellpadding="0" cellspacing="0" style="margin:18px 0 8px;">{"".join(cards)}</table>'

    coupon_html = ""
    if coupon_code:
        safe_coupon = html.escape(coupon_code)
        coupon_html = f"""
        <div style="margin:18px 0;padding:14px 18px;background:#FCF7EE;border:1px dashed #C5892F;border-radius:10px;text-align:center;">
          <div style="font-size:11px;text-transform:uppercase;letter-spacing:1.2px;color:#9D6616;font-weight:700;">Community Privilege Code</div>
          <div style="font-size:20px;font-weight:700;color:#1E1915;letter-spacing:2px;margin-top:4px;">{safe_coupon}</div>
        </div>
        """

    unsub_block = (
        f'<a href="{html.escape(unsubscribe_url)}" style="color:#8C8277;text-decoration:underline;">Unsubscribe</a>'
        if unsubscribe_url
        else ""
    )

    return f"""
    <!DOCTYPE html>
    <html>
      <body style="margin:0;padding:24px;background-color:#FBF9F5;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#1E1915;">
        <table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;background:#FFFFFF;border:1px solid #EAE0D0;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="background:#191614;padding:26px 28px;text-align:center;">
              <div style="font-family:Georgia,serif;font-size:24px;font-weight:700;color:#FFFFFF;letter-spacing:0.5px;">{safe_brand}</div>
              <div style="font-size:11px;color:#E0B46E;text-transform:uppercase;letter-spacing:2px;margin-top:4px;">Pure Vedic Samagri &amp; Community</div>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;">
              <div style="font-size:11px;font-weight:700;color:#C5892F;text-transform:uppercase;letter-spacing:1.4px;margin-bottom:8px;">{safe_eyebrow}</div>
              <h1 style="font-family:Georgia,serif;font-size:24px;line-height:1.25;color:#1E1915;margin:0 0 12px;">{safe_headline}</h1>
              <p style="font-size:14px;line-height:1.65;color:#4A423B;margin:0 0 16px;">{safe_intro}</p>
              {coupon_html}
              {items_html}
              <div style="text-align:center;margin-top:24px;">
                <a href="{html.escape(cta_url)}" style="display:inline-block;padding:12px 28px;background:#C5892F;color:#FFFFFF;font-size:14px;font-weight:600;border-radius:999px;text-decoration:none;">{html.escape(cta_text)}</a>
              </div>
            </td>
          </tr>
          <tr>
            <td style="background:#FAF7F2;padding:18px 28px;border-top:1px solid #EAE0D0;text-align:center;font-size:12px;color:#7D736B;">
              You are receiving this email because you joined the {safe_brand} community for weekly digests, new arrivals, and special updates.<br/>
              {unsub_block}
            </td>
          </tr>
        </table>
      </body>
    </html>
    """


async def dispatch_and_log_email(
    cfg: Dict[str, Any],
    to_email: str,
    email_type: str,
    subject: str,
    html_body: str,
    text_body: str,
    metadata: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    status, error_msg = await asyncio.to_thread(_send_smtp_sync, cfg, to_email, subject, html_body, text_body)
    now = datetime.now(timezone.utc).isoformat()
    log_doc = {
        "id": f"mail-{uuid.uuid4().hex[:8]}",
        "recipientEmail": to_email,
        "type": email_type,
        "subject": subject,
        "status": status,
        "error": error_msg,
        "metadata": metadata or {},
        "sentAt": now,
    }
    try:
        await email_logs_col.insert_one(log_doc)
    except Exception as e:
        print(f"Email log insert error: {e}")
    return log_doc


async def send_community_welcome_email(email: str, unsubscribe_token: str) -> Dict[str, Any]:
    cfg = await get_newsletter_email_config()
    site_url = cfg["siteUrl"]
    unsub_url = f"{site_url}/api/newsletter/unsubscribe?token={unsubscribe_token}"

    featured_cursor = products_col.find({}).sort("isBestseller", -1).limit(3)
    featured_docs = await featured_cursor.to_list(length=3)
    items = [
        {
            "title": p.get("title"),
            "subtitle": p.get("subtitle") or "Pure Handcrafted Offering",
            "price": f"₹{int(float((p.get('variants') or [{}])[0].get('price') or 0))}" if p.get("variants") else "",
            "image": (p.get("images") or [{}])[0].get("url", ""),
            "url": f"{site_url}/products/{p.get('slug')}",
        }
        for p in featured_docs
    ]

    subject = f"Welcome to the {cfg['brandName']} Community — Your 10% Code VEDIC10"
    intro = (
        "Thank you for joining our community! Every week, we will send you our curated digest featuring newly launched products, "
        "seasonal festival collections, journal articles, and subscriber-only privileges."
    )
    html_body = render_community_email_html(
        brand_name=cfg["brandName"],
        eyebrow="Welcome to Our Community",
        headline="Your Weekly Vedic Offerings & New Arrivals Start Here",
        intro=intro,
        items=items,
        coupon_code="VEDIC10",
        cta_text="Shop Bestsellers",
        cta_url=f"{site_url}/collections/bestsellers",
        unsubscribe_url=unsub_url,
    )
    text_body = f"{subject}\n\n{intro}\nUse code VEDIC10 at {site_url}\nUnsubscribe: {unsub_url}"
    return await dispatch_and_log_email(cfg, email, "WELCOME_COMMUNITY", subject, html_body, text_body)


async def notify_subscribers_of_addition(
    event_type: str,
    title: str,
    subtitle: str,
    relative_path: str,
    image_url: str = "",
    price_text: str = "",
    coupon_code: Optional[str] = None,
) -> int:
    """Notify all active community subscribers whenever a new product, collection, blog, or offer is added."""
    cfg = await get_newsletter_email_config()
    if not cfg.get("autoNotifyAdditions", True):
        return 0

    subscribers = await newsletter_col.find({"status": {"$ne": "UNSUBSCRIBED"}}).to_list(length=2000)
    if not subscribers:
        return 0

    site_url = cfg["siteUrl"]
    target_url = f"{site_url}{relative_path}" if relative_path.startswith("/") else relative_path

    label_map = {
        "NEW_PRODUCT": ("New Arrival", f"New Product Launched: {title}", "Explore our newest handcrafted addition, now live on the storefront."),
        "NEW_COLLECTION": ("New Collection", f"New Collection Added: {title}", "Discover our latest curated collection crafted for your daily rituals."),
        "NEW_BLOG": ("New Journal Story", f"New Reading: {title}", "A new article has been published in the VedaPavitra Sacred Journal."),
        "NEW_OFFER": ("New Offer & Update", f"New Store Update: {title}", "A new seasonal offer or festive announcement is now live."),
    }
    eyebrow, subject, default_intro = label_map.get(
        event_type,
        ("Community Update", f"New Addition: {title}", "Something new has been added to our storefront."),
    )
    intro = f"{default_intro}\n\n{subtitle}" if subtitle else default_intro

    sent_count = 0
    for sub in subscribers:
        email = sub.get("email")
        if not email:
            continue
        token = sub.get("unsubscribeToken") or ""
        unsub_url = f"{site_url}/api/newsletter/unsubscribe?token={token}" if token else None
        html_body = render_community_email_html(
            brand_name=cfg["brandName"],
            eyebrow=eyebrow,
            headline=title,
            intro=intro,
            items=[
                {
                    "title": title,
                    "subtitle": subtitle,
                    "price": price_text,
                    "image": image_url,
                    "url": target_url,
                }
            ],
            coupon_code=coupon_code,
            cta_text="View Now",
            cta_url=target_url,
            unsubscribe_url=unsub_url,
        )
        text_body = f"{subject}\n\n{intro}\nView: {target_url}"
        await dispatch_and_log_email(
            cfg,
            email,
            event_type,
            subject,
            html_body,
            text_body,
            metadata={"title": title, "path": relative_path},
        )
        sent_count += 1

    return sent_count


async def send_weekly_digest_to_subscribers(force_all: bool = False) -> Dict[str, Any]:
    """Send weekly community digest emails summarizing recent products, collections, blogs, and offers."""
    cfg = await get_newsletter_email_config()
    if not force_all and not cfg.get("weeklyDigestEnabled", True):
        return {"sent": 0, "skipped": True, "reason": "Weekly digest disabled"}

    now_dt = datetime.now(timezone.utc)
    week_ago_dt = now_dt - timedelta(days=7)
    week_ago_iso = week_ago_dt.isoformat()

    subscribers = await newsletter_col.find({"status": {"$ne": "UNSUBSCRIBED"}}).to_list(length=2000)
    due_subscribers = []
    for sub in subscribers:
        if force_all:
            due_subscribers.append(sub)
            continue
        last_sent = sub.get("lastDigestSentAt") or sub.get("subscribedAt")
        if not last_sent:
            due_subscribers.append(sub)
            continue
        try:
            dt = datetime.fromisoformat(str(last_sent).replace("Z", "+00:00"))
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            if (now_dt - dt) >= timedelta(days=7):
                due_subscribers.append(sub)
        except Exception:
            due_subscribers.append(sub)

    if not due_subscribers:
        return {"sent": 0, "due": 0, "totalActive": len(subscribers)}

    site_url = cfg["siteUrl"]

    # Collect items added in last 7 days, falling back to recent/featured items
    new_products = await products_col.find({"createdAt": {"$gte": week_ago_iso}}).limit(4).to_list(length=4)
    if not new_products:
        new_products = await products_col.find({}).sort("createdAt", -1).limit(3).to_list(length=3)

    new_blogs = await blogs_col.find({"createdAt": {"$gte": week_ago_iso}}).limit(2).to_list(length=2)
    new_cols = await collections_col.find({"createdAt": {"$gte": week_ago_iso}}).limit(2).to_list(length=2)
    active_coupons = await coupons_col.find({"isActive": True}).limit(1).to_list(length=1)

    digest_items: List[Dict[str, Any]] = []
    for p in new_products:
        v0 = (p.get("variants") or [{}])[0]
        price_str = f"₹{int(float(v0.get('price') or 0))}" if v0.get("price") else ""
        digest_items.append({
            "title": p.get("title"),
            "subtitle": p.get("subtitle") or "Storefront Highlight",
            "price": price_str,
            "image": (p.get("images") or [{}])[0].get("url", ""),
            "url": f"{site_url}/products/{p.get('slug')}",
        })
    for c in new_cols:
        digest_items.append({
            "title": f"Collection: {c.get('title') or c.get('name')}",
            "subtitle": (c.get("description") or "")[:90],
            "image": c.get("imageUrl") or "",
            "url": f"{site_url}/collections/{c.get('slug')}",
        })
    for b in new_blogs:
        digest_items.append({
            "title": f"Journal: {b.get('title')}",
            "subtitle": (b.get("excerpt") or "")[:90],
            "image": b.get("coverImage") or "",
            "url": f"{site_url}/blogs/{b.get('slug')}",
        })

    coupon_code = active_coupons[0].get("code") if active_coupons else "VEDIC10"
    subject = f"This Week at {cfg['brandName']} — New Products, Stories & Offerings"
    intro = (
        "Here is your weekly digest from our community! Explore our newest handcrafted products, curated collections, "
        "and recent additions made for your daily rituals."
    )

    sent_count = 0
    now_iso = now_dt.isoformat()
    for sub in due_subscribers:
        email = sub.get("email")
        if not email:
            continue
        token = sub.get("unsubscribeToken") or ""
        unsub_url = f"{site_url}/api/newsletter/unsubscribe?token={token}" if token else None
        html_body = render_community_email_html(
            brand_name=cfg["brandName"],
            eyebrow="Weekly Community Digest",
            headline="Fresh Arrivals & Highlights This Week",
            intro=intro,
            items=digest_items,
            coupon_code=coupon_code,
            cta_text="Visit Storefront",
            cta_url=site_url,
            unsubscribe_url=unsub_url,
        )
        text_body = f"{subject}\n\n{intro}\nVisit: {site_url}"
        await dispatch_and_log_email(
            cfg,
            email,
            "WEEKLY_DIGEST",
            subject,
            html_body,
            text_body,
            metadata={"itemCount": len(digest_items)},
        )
        await newsletter_col.update_one(
            {"_id": sub["_id"]},
            {"$set": {"lastDigestSentAt": now_iso}},
        )
        sent_count += 1

    return {
        "sent": sent_count,
        "due": len(due_subscribers),
        "totalActive": len(subscribers),
        "smtpConfigured": cfg["configured"],
    }


async def send_custom_community_broadcast(
    subject: str,
    message: str,
    cta_text: str = "Explore Storefront",
    cta_path: str = "/",
) -> Dict[str, Any]:
    """Send an on-demand announcement broadcast from Admin to all active subscribers."""
    cfg = await get_newsletter_email_config()
    site_url = cfg["siteUrl"]
    target_url = f"{site_url}{cta_path}" if cta_path.startswith("/") else cta_path
    subscribers = await newsletter_col.find({"status": {"$ne": "UNSUBSCRIBED"}}).to_list(length=2000)

    sent_count = 0
    for sub in subscribers:
        email = sub.get("email")
        if not email:
            continue
        token = sub.get("unsubscribeToken") or ""
        unsub_url = f"{site_url}/api/newsletter/unsubscribe?token={token}" if token else None
        html_body = render_community_email_html(
            brand_name=cfg["brandName"],
            eyebrow="Community Announcement",
            headline=subject,
            intro=message,
            cta_text=cta_text or "Explore Storefront",
            cta_url=target_url,
            unsubscribe_url=unsub_url,
        )
        text_body = f"{subject}\n\n{message}\n{target_url}"
        await dispatch_and_log_email(cfg, email, "ADMIN_BROADCAST", subject, html_body, text_body)
        sent_count += 1

    return {"sent": sent_count, "smtpConfigured": cfg["configured"]}


async def weekly_digest_scheduler_loop(stop_event: asyncio.Event):
    """Background weekly digest loop running cleanly inside FastAPI lifespan."""
    while not stop_event.is_set():
        try:
            await send_weekly_digest_to_subscribers(force_all=False)
        except Exception as exc:
            print(f"Weekly digest scheduler error: {exc}")
        try:
            await asyncio.wait_for(stop_event.wait(), timeout=3600)
        except asyncio.TimeoutError:
            continue
