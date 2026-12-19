"""Exercise and read back the print packet from the distributed file:// HTML."""
import io
import os
import re
import shutil
import sys
import tempfile
import unicodedata
from collections import Counter
from pathlib import Path

from playwright.sync_api import sync_playwright
from pypdf import PdfReader

ROOT = Path(__file__).resolve().parents[1]
ARTIFACT = Path(sys.argv[1]).resolve() if len(sys.argv)>1 else ROOT/"Cutgrove.html"
CHECKS = Counter()


def ck(result, message, group="packet"):
    assert result, message
    CHECKS[group] += 1


def print_pages(page, format, name):
    pdf = page.pdf(format=format, print_background=False, tagged=True)
    if os.environ.get("CAPTURE_DIR"):
        (Path(os.environ["CAPTURE_DIR"])/f"{name}.pdf").write_bytes(pdf)
    return [" ".join(unicodedata.normalize("NFKC",p.extract_text()).split()) for p in PdfReader(io.BytesIO(pdf)).pages]


def configure(page, width, height, kerf, margin, parts):
    for key, val in dict(width=width, height=height, kerf=kerf, margin=margin, parts=parts).items():
        page.locator(f"#{key}").fill(str(val))
    page.get_by_role("button", name="Plan cuts").click()


with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
    html = Path(tmp)/"Cutgrove.html"
    shutil.copyfile(ARTIFACT, html)
    browser = pw.chromium.launch(
        executable_path=os.environ.get("CHROMIUM"),
        args=["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"],
    )
    ctx = browser.new_context(offline=True, viewport={"width":1360,"height":900}, accept_downloads=True)
    requests, errors = [], []
    ctx.on("request",lambda req:requests.append(req.url))
    page = ctx.new_page()
    page.on("pageerror",lambda error:errors.append(str(error)))
    page.goto(html.as_uri())
    loc = page.locator
    print_button = page.get_by_role("button",name="Print cut packet")
    ck(print_button.is_visible() and print_button.is_enabled(), "print action available")
    ck(not loc("#print-packet").is_visible(), "print-only content stays off screen")
    loc("#sheet-1").click()
    loc("#cut-1").click()
    page.evaluate("() => {window.printCalls = 0; window.print = () => {window.printCalls++;};}")
    print_button.focus()
    page.keyboard.press("Enter")
    ck(page.evaluate("window.printCalls") == 1, "keyboard invokes native print " + str(errors) + str(page.evaluate("window.printCalls")))
    ck(loc(".packet-sheet").count() == 2, "selected sheet does not filter the packet")
    ck(loc(".packet-map rect[fill='#6b2810']").count() == 0, "screen highlight does not change print")
    tables=loc(".packet-sheet table").all()
    ck([t.locator("tbody tr").count() for t in tables] == [9,5,12,6], "demo: 21 cuts and 11 parts")
    ck(loc(".packet-sheet tbody tr").first.all_text_contents() ==
       ["01S1 · 1184 × 584 mmVertical · 270 mm from leftS1A / S1B"], "exact first cut, child sections")
    ids=loc("svg [id]").evaluate_all("(nodes) => nodes.map(n => n.id)")
    ck(len(ids) == len(set(ids)), "no duplicate SVG grid/title IDs with multiple diagrams")
    ck(loc("#packet-2-map-title").count() == 1, "second map is individually named")
    ck(not loc("#print-packet").is_visible(), "making a packet doesn't switch view")
    ck(loc("#sheet-1").get_attribute("aria-current") == "true", "screen selection is unchanged")

    for form in ("A4","Letter"):
        pages=print_pages(page,form,form)
        ck(len(pages) == 2, f"{form}: demo has exactly two pages: {len(pages)}", "pdf")
        ck("Sheet 1 of 2" in pages[0] and "Sheet 2 of 2" in pages[1], f"{form}: each sheet starts on its own page","pdf")
        ck("Sheet 2 of 2" not in pages[0] and "Sheet 1 of 2" not in pages[1], "no interleaved sheets","pdf")
        ck("21 straight cuts" in pages[0] and "11 of 11 parts placed" in pages[0], "packet summary","pdf")
        ck("3.2 mm" in pages[0] and "1184 × 584 mm" in pages[0], "kerf and usable frame","pdf")
        ck("first is on the left for a vertical cut or on top for a horizontal cut" in pages[0] and "Kerf 3.2 mm · Margin 8 mm per edge" in pages[1], "section order and stock specs on separated sheets","pdf")
        ck("270 mm from left" in pages[0] and "S1A / S1B" in pages[0], "first measured instruction","pdf")
        ck("12 S2" in pages[1] and "Parts on this sheet" in pages[1], "last cut and parts on sheet 2","pdf")
        ck(all("Build your cut list" not in p and "Print cut packet" not in p for p in pages),"no app controls on paper","pdf")
        ck(not loc("#print-packet").is_visible(), "print restores screen state")

    loc("#width").fill("400")
    ck(print_button.is_disabled(),"edited inputs disable stale packet")
    ck("No current plan" in print_pages(page,"Letter","stale")[0], "browser print shortcut does not leak stale plan","pdf")
    page.get_by_role("button", name="Load workshop demo").click()
    ck(print_button.is_enabled(), "demo refresh re-enables packet")
    loc("#parts").fill("invalid")
    page.get_by_role("button",name="Plan cuts").click()
    ck(print_button.is_disabled(), "validation failure keeps print blocked")
    ck("Choose Plan cuts with valid inputs" in print_pages(page,"A4","invalid")[0], "invalid-input browser print is explicit","pdf")

    configure(page,100,40,3,0,"Pair,48.5,40,2,fixed\nOversize,200,80,1,fixed")
    pages=print_pages(page,"A4","partial")
    ck(len(pages)==2 and "Sheet 1 of 1" in pages[0] and "Unplaced parts" in pages[1],"partial plan has an independent checklist","pdf")
    ck("48.5 mm from left" in pages[0] and "48.5 × 40 mm" in pages[0],"decimal shares retained","pdf")
    ck("Oversize #1 200 × 80 mm No" in pages[1],"unplaced name, dimensions and grain rule","pdf")
    ck("Cut sequence" not in pages[1],"no false instructions for unplaced","pdf")

    populate="Part " + "ABCDE"*7
    configure(page,100,40,0,0,populate+",100,40,1,fixed")
    pages=print_pages(page,"Letter","exact")
    ck(len(pages)==1 and "No cuts within the usable frame" in pages[0], "exact fit has an explicit zero-cut message","pdf")
    ck("".join((populate+" #1").split()) in "".join(pages[0].split()),"long label remains complete","pdf")
    configure(page,100,40,0,0,"None fits,200,80,2,rotate")
    ck(print_button.is_enabled(),"only-unplaced reports remain printable")
    pages=print_pages(page,"Letter","nofit")
    ck(len(pages)==1 and "0 sheets / 0 of 2 parts placed" in pages[0],"all-unplaced uses a single page","pdf")
    ck(all(k in pages[0] for k in ["None fits #1","None fits #2","200 × 80 mm Yes"]),"all-unplaced preserves distinct quantities and rule","pdf")
    ck("Sheet 1" not in pages[0] and "Cut sequence" not in pages[0],"no empty plan sheet","pdf")

    configure(page,1200,600,2,0,"Small tile,75,75,80,rotate")
    pages=print_pages(page,"Letter","long")
    cmd_text=" ".join(pages)
    ck(len(pages)>2,"dense sheet uses continuation pages","pdf")
    ck("Small tile #1 " in cmd_text and "Small tile #80 " in cmd_text,"first and last entries survive breaks","pdf")
    ck(len(re.findall(r"Small tile #\d+\s+75 × 75 mm",cmd_text))==80,"all 80 part rows appear exactly once","pdf")
    ck(cmd_text.count("Offset from parent edge")>=2,"cut column names repeat where needed","pdf")
    ck("Sheet 1 of 1" in pages[0],"long list remains one physical stock sheet","pdf")

    configure(page,100,40,0,0,"<img src=x onerror=alert(1)>,100,40,1,fixed")
    page.evaluate("window.dispatchEvent(new Event('beforeprint'))")
    ck("<img src=x onerror=alert(1)>" in loc(".packet-sheet td").first.text_content(),"part label remains literal")
    ck(loc("#print-packet img").count()==0,"part label creates no document elements")
    ck(not errors,"no page errors, "+str(errors),"offline")
    ck(not [url for url in requests if url!=html.as_uri()],"no external requests: "+str(requests),"offline")
    print(f"{sum(CHECKS.values())} passed", dict(CHECKS), f"Chromium {browser.version}")
    browser.close()
