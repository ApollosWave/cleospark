# Rails ERB Integration

cleospark works in Rails without Svelte. Load `cleospark/theme.css` once in your layout, then use either the Stimulus mounter or zero-JS server rendering.

## 1. Helper (`app/helpers/cleospark_helper.rb`)

Pass chart specs as JSON inside a data attribute. Keep untrusted strings out of raw HTML; `cleospark/ssr` escapes dynamic labels and colors, and Rails `tag.div` escapes the JSON attribute automatically.

```ruby
module CleosparkHelper
  def cleospark_chart(spec, id: nil, css_class: nil, height: 260)
    data_attrs = {
      controller: "cleospark",
      cleospark_spec_value: spec.to_json
    }
    classes = ["cs-root", css_class].compact.join(" ")
    tag.div("", id: id, class: classes, style: "min-height: #{height.to_i}px", data: data_attrs)
  end
end
```

In an ERB view:

```erb
<%= cleospark_chart(
  {
    id: "revenue-7d",
    title: "Revenue (7 days)",
    kind: "line",
    height: 260,
    data: {
      x: @days.map { |d| d.iso8601 },
      series: [
        { id: "rev", label: "Revenue", color: "#2a6f97", y: @totals }
      ]
    }
  }
) %>
```

## 2. Stimulus Controller (`app/javascript/controllers/cleospark_controller.js`)

Install `cleospark` from the GitHub Releases tarball (`npm install https://github.com/ApollosWave/cleospark/releases/download/v0.1.1/cleospark-0.1.1.tgz`) or pin the built `dist/vanilla/index.js` and `dist/theme.css` files in your asset pipeline.

```js
import { Controller } from '@hotwired/stimulus';
import { mountChart } from 'cleospark/vanilla';

export default class extends Controller {
  static values = { spec: Object };

  connect() {
    this.chart = mountChart(this.element, this.specValue);
  }

  specValueChanged() {
    if (this.chart) {
      this.chart.update(this.specValue);
    }
  }

  disconnect() {
    this.chart?.destroy();
    this.chart = null;
  }
}
```

## 3. Zero-JS SSR Option

If you need HTML with zero browser JavaScript, run a small Node worker script that imports `renderToHTML` or `renderToSVG` from `cleospark/ssr` (or `renderCohortGrid` from `cleospark/cohort` and `renderDistributionStrip` from `cleospark/distribution-bar`).

```js
// scripts/render_chart.mjs
import { renderToHTML } from 'cleospark/ssr';

const chunks = [];
for await (const chunk of process.stdin) {
  chunks.push(chunk);
}
const spec = JSON.parse(Buffer.concat(chunks).toString('utf8'));
process.stdout.write(renderToHTML(spec));
```

In Ruby, pass the JSON spec over stdin with `Open3.capture2` (never interpolate user data into shell commands).

```ruby
require "open3"

def cleospark_ssr_html(spec)
  out, status = Open3.capture2("node", Rails.root.join("scripts/render_chart.mjs").to_s, stdin_data: spec.to_json)
  raise "cleospark SSR failed" unless status.success?

  out.html_safe
end
```

For high request rates, keep one long-lived Node process or pre-render SVG strings in a background job instead of spawning Node per request.
