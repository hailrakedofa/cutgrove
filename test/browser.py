"""Exercise the packaged HTML from an empty folder with networking disabled."""
import csv
import io
import os
import shutil
import sys
import xml.etree.ElementTree as ET
from collections import Counter
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
artifact = Path(sys.argv[1]).resolve() if len(sys.argv)>1 else root/"Cutgrove.html"
counts=Counter()
def ck(value, why, group="workflow"):
    assert value, why
    counts[group] += 1

def download(page, ident):
    with page.expect_download() as ev:
        page.locator("#"+ident).click()
    artifact = ev.value
    ck(artifact.failure() is None, ident+" download", "export")
    return artifact.suggested_filename, Path(artifact.path()).read_bytes()

def csvread(text):
    return list(csv.DictReader(io.StringIO(text.decode("utf-8"))))

def audit(page, mode):
    path = os.environ.get("AXE_JS")
    if path:
        if not page.evaluate("Boolean(window.axe)"):
            page.evaluate(Path(path).read_text())
        failures = page.evaluate("""async () => (await axe.run({runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}})).violations.map(v=>[v.id,v.nodes.map(n=>n.target)])""")
        ck(not failures, f"{mode} {failures}", "axe")

def capture(page, name):
    if os.environ.get("CAPTURE"):
        page.screenshot(path=str(root/"assets"/name),type="png",full_page=True)

with TemporaryDirectory() as tmp,sync_playwright() as pw:
    target=Path(tmp)/"Cutgrove.html"
    shutil.copyfile(artifact,target)
    browser=pw.chromium.launch(executable_path=os.environ.get("CHROMIUM"),args=["--no-sandbox","--disable-dev-shm-usage","--disable-gpu","--single-process"])
    ctx=browser.new_context(offline=True,viewport={"width":1360,"height":980},accept_downloads=True)
    traffic=[];errors=[]
    ctx.on("request",lambda req:traffic.append(req.url))
    page=ctx.new_page()
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto(target.as_uri())
    loc=page.locator
    ck(page.title()=="Cutgrove · Sheet Cut Planner","page title")
    ck(loc("#plan-chip").inner_text()=="WORKSHOP DEMO","demo state")
    ck(loc("#summary strong").all_text_contents()==["2","11 / 11","77.3%"],"demo's exact result")
    ck(loc("#sheet-nav button").count()==2,"two sheet selectors")
    ck(loc("#cut-1").inner_text().splitlines()==["01","Vertical · 270 mm","S1"],"first exact cut")
    ck(loc("#map-title").text_content()=="Sheet 1, 1200 × 600 mm, 5 parts","first sheet SVG")
    ck(loc("#cut-1").get_attribute("aria-pressed")=="false","cut starts unselected")
    loc("#cut-1").focus()
    page.keyboard.press("Space")
    ck(loc("#cut-1").get_attribute("aria-pressed")=="true","keyboard cut selection")
    ck(loc("#sequence-note").inner_text()=="Step 1: start with section S1 (1184 × 584 mm). Vertical at 270 mm from its left edge. Sections S1A and S1B remain.","relative cut explanation")
    ck(loc("#diagram rect[fill='#6b2810']").count()==1,"kerf is highlighted")
    ck(loc("#cut-1:focus").count()==1,"keyboard focus preserved")
    audit(page,"desktop with cut selected")
    capture(page,"demo.png")
    loc("#reset-cut").click()
    ck(loc("#cut-1:focus").count()==1,"clear returns focus to the cut")
    ck(loc("#diagram rect[fill='#6b2810']").count()==0,"cleared cut")
    loc("#sheet-1").click()
    ck(loc("#sheet-1").get_attribute("aria-current")=="true","selected second sheet")
    ck(loc("#sheet-1:focus").count()==1,"sheet keyboard focus preserved")
    ck(loc("#map-title").text_content()=="Sheet 2, 1200 × 600 mm, 6 parts","second sheet SVG")
    ck(loc("#cuts button").count()==12,"second ordered plan")
    loc("#part-detail summary").click()
    ck(loc("#part-legend li").count()==6,"6 labels in sheet legend")
    ck(any("rotated" in s for s in loc("#part-legend li").all_text_contents()),"rotation printed in text, not color alone")

    fn,contents=download(page,"save-svg")
    ck(fn=="cutgrove-sheet-2.svg","selected sheet download","export")
    parsed=ET.fromstring(contents); ns={"s":"http://www.w3.org/2000/svg"}
    ck(parsed.tag.endswith("}svg"),"valid image file","export")
    ck(parsed.find("s:title",ns).text.startswith("Sheet 2"),"SVG sheet title","export")
    ck(parsed.get("width").endswith("mm"),"physical dimensions labelled in SVG","export")
    ck(parsed.find(".//s:script",ns) is None,"static SVG","export")
    fn,contents=download(page,"save-cuts")
    cuts=csvread(contents)
    ck(len(cuts)==21,"21 cut rows across both sheets","export")
    ck(cuts[0]["offset_mm"]=="270" and cuts[0]["kerf_mm"]=="3.2","exact cut dimensions in CSV","export")
    ck(cuts[0]["keep_left_or_top"]=="S1A" and cuts[0]["right_or_bottom"]=="S1B","cut section IDs export","export")
    ck(cuts[-1]["sheet"]=="2","both sheets export","export")
    fn,contents=download(page,"save-parts")
    parts=csvread(contents)
    ck(len(parts)==11 and {p["status"] for p in parts}=={"placed"},"all 11 part pieces exported","export")
    ck(all(row["section"].startswith("S"+row["sheet"]) for row in parts),"part-to-section identities","export")

    for id,value in {"width":"100","height":"40","kerf":"3","margin":"0","parts":'Pair,48.5,40,2,fixed\nOversize,200,80,1,fixed'}.items():loc("#"+id).fill(value)
    ck(loc("#plan-chip").inner_text()=="PREVIOUS PLAN","stale map plainly labeled")
    ck(all(loc("#"+s).is_disabled() for s in ["save-parts","save-cuts","save-svg"]),"stale downloads blocked")
    loc("button[type=submit]").click()
    ck(loc("#summary strong").all_text_contents()==["1","2 / 3","97.0%"],"precision and oversize")
    ck("Oversize ×1" in loc("#notice").inner_text(),"oversize listed")
    ck(loc("#cuts button").count()==1,"one cut suffices")
    ck("48.5 mm" in loc("#cut-1").inner_text(),"exact half width")
    fn,b=download(page,"save-parts")
    rows=csvread(b)
    ck(rows[1]["x_mm"]=="51.5" and rows[2]["status"]=="does not fit","position plus unplaced piece","export")
    audit(page,"partially fitting layout")

    loc("#parts").fill('=HYPERLINK("x"),100,40,1,fixed')
    loc("button[type=submit]").click()
    ck(loc("#cuts button").count()==0,"exact fit no cuts")
    fn,b=download(page,"save-parts")
    ck(csvread(b)[0]["part"]=='\'=HYPERLINK("x")',"spreadsheet formula neutralized","export")
    loc("#parts").fill('<script>alert(1)</script>,100,40,1,fixed')
    loc("button[type=submit]").click()
    ck(loc("#diagram svg script").count()==0,"input label cannot inject into SVG")
    ck("<script>" in loc("#diagram svg g title").text_content(),"literal part label still shown")
    loc("#parts").fill("Bad, 100, 40, 1, arbitrary")
    loc("button[type=submit]").click()
    ck("Line 1" in loc("#form-status").inner_text(),"bad line explained")
    ck(loc("#save-parts").is_disabled(),"invalid state does not export stale data")
    audit(page,"input validation")
    loc("#parts").fill("Never,200,100,1,fixed")
    loc("button[type=submit]").click()
    ck(loc("#summary strong").all_text_contents()==["0","0 / 1","0.0%"],"no fit")
    ck(loc("#save-svg").is_disabled(),"no SVG from no fit")
    ck(loc("#save-parts").is_enabled(),"unplaced report still available")
    ck(loc("#diagram .empty").is_visible(),"blank state shown")
    audit(page,"all pieces unplaced")
    loc("#demo").click()

    for i,width in enumerate([320,335,350,375,390,414,450,520,600,659,660,661,700,800,850,851,960,1150,1360,1570]):
        page.set_viewport_size({"width":width,"height":850 if width>=700 else 820})
        ck(page.evaluate("document.documentElement.scrollWidth === innerWidth"),f"no viewport scroll at {width}","layout")
        ck(loc("#setup").bounding_box()["width"]>180,f"form min width {width}","layout")
        ck(loc("#diagram svg").bounding_box()["width"]>175,f"diagram min width {width}","layout")
        ck(loc("#save-svg").is_visible(),f"available export at {width}","layout")
        if i%2==0:audit(page,f"viewport {width}")
        if width==390:capture(page,"mobile.png")

    ck(not errors,"browser errors: "+str(errors),"offline")
    ck(not [url for url in traffic if url!=target.as_uri() and not url.startswith("blob:")],"external requests: "+str(traffic),"offline")
    ck(page.evaluate("localStorage.length === 0 && sessionStorage.length === 0"),"no client persistence","offline")
    print(f"{sum(counts.values())} passed",dict(counts),f"Chromium {browser.version}")
    browser.close()
