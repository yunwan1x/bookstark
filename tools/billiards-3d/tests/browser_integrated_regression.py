"""Extra Chromium regression around the six + mute integration.

Exercises the short-travel touch release, an early-clock diagnostic, and desktop
mouse/keyboard activation. Includes no source changes, downloads, or packaging.
"""
import argparse
import json
from pathlib import Path

from playwright.sync_api import sync_playwright

from browser_checkpoint import (
    CLOCK, MODE8, SHOOT, URL, configure, low_power, menu_action, open_game, preview, touch_path, validate,
)


def touch_regression(browser, paths, out):
    errors = []
    with browser.new_context(
        viewport={'width': 667, 'height': 375},
        device_scale_factor=1, is_mobile=True, has_touch=True, service_workers='block',
    ) as context:
        page = context.new_page()
        configure(page, paths, errors)
        open_game(page)
        low_power(page)
        page.evaluate('events.length = 0')
        touch_path(page, -10, edge=True)
        events = page.evaluate('events')
        validate(['pointerup', 'touch', True] in events, events)
        validate(page.is_enabled(SHOOT), 'short drag ending outside the button fired the cue')
        menu_action(page, MODE8)
        menu_action(page, '#btnNewMatch')
        skewed = page.evaluate("""async () => {
          const now = performance.now.bind(performance);
          Object.defineProperty(performance,'now',{configurable:true,value:()=>now()-8000});
          try {
            let readings = [];
            for (let i=0;i<6;i++) {
              await new Promise(done=>setTimeout(done,170));
              readings.push(document.querySelector('#turnTimerText').textContent);
            }
            return readings;
          } finally { delete performance.now; }
        }""")
        validate(skewed == ['25s'] * 6, skewed)
        page.wait_for_function("document.querySelector('#turnTimerText').textContent==='23s'", polling=40)
        validate(not errors, errors)
        return {'trusted_short_drag_events': events, 'outside_release_no_shot': True,
                'simulated_early_tick_readings': skewed, 'natural_clock_after': page.inner_text(CLOCK)}


def desktop_regression(browser, paths, out):
    errors = []
    with browser.new_context(
        viewport={'width': 1280, 'height': 720}, service_workers='block',
    ) as context:
        page = context.new_page()
        configure(page, paths, errors)
        page.goto(URL + 'index.html')
        page.wait_for_selector('#gameRoot[data-ready="true"]')
        validate(page.evaluate("matchMedia('(pointer:fine)').matches"), 'not fine pointer')
        box = page.locator(SHOOT).bounding_box()
        x, y = box['x'] + 3, box['y'] + box['height']/2
        page.mouse.move(x, y)
        page.mouse.down()
        page.mouse.move(x - 10, y)
        page.mouse.up()
        validate(page.is_enabled(SHOOT), 'mouse release outside fired')
        page.evaluate('events.length = 0')
        page.click(SHOOT)
        validate(page.is_disabled(SHOOT), 'mouse click did not fire')
        mouse = page.evaluate('events')
        validate(['pointerup', 'mouse', True] in mouse, mouse)
        menu_action(page, '#btnNewMatch')
        page.evaluate('events.length = 0')
        page.locator(SHOOT).focus()
        page.keyboard.press('Enter')
        validate(page.is_disabled(SHOOT), 'semantic keyboard click did not fire')
        keyboard = page.evaluate('events')
        validate(any(e[0] == 'click' and e[2] for e in keyboard), keyboard)
        menu_action(page, '#btnNewMatch')
        page.screenshot(path=out/'desktop.png')
        validate(not errors, errors)
        return {'mouse_outside_release_no_shot': True, 'mouse_shot_events': mouse,
                'keyboard_shot_events': keyboard}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    parser.add_argument('out', type=Path)
    parser.add_argument('--chromium', required=True)
    args = parser.parse_args()
    args.out.mkdir()
    paths = preview(args.root.resolve())
    results = {}
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=args.chromium, headless=True,
            args=['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'])
        results['chromium'] = browser.version
        try:
            results['touch'] = touch_regression(browser, paths, args.out)
            results['desktop'] = desktop_regression(browser, paths, args.out)
            results['passed'] = True
        finally:
            browser.close()
            data = json.dumps(results, indent=2, ensure_ascii=False)
            (args.out/'result.json').write_text(data+'\n')
            print(data)


if __name__ == '__main__':
    main()
