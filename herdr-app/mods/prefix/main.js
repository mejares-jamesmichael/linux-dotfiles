// Prefix overlay (tmux / Herdr TUI style) triggered by ctrl-space.
// Shows a live PREFIX / RESIZE indicator and key hints, runs the chosen command,
// and closes immediately (except resize mode, which stays open for repeated taps).

import { View, div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { run, props, closeOverlay, theme, checking } from "herdr";

const IGNORED_KEYS = new Set([
  "shift", "control", "ctrl", "alt", "option", "platform", "meta", "super", "capslock",
]);

const GROUPS = [
  {
    title: "Panes",
    items: [
      { key: "h", label: "split down", cmd: "pane.split", args: { direction: "down" } },
      { key: "v", label: "split right", cmd: "pane.split", args: { direction: "right" } },
      { key: "x", label: "close", cmd: "pane.close" },
      { key: "z", label: "zoom", cmd: "pane.zoom" },
      { key: "O", label: "rename", cmd: "pane.rename" },
    ],
  },
  {
    title: "Tabs",
    items: [
      { key: "c", label: "new", cmd: "tab.new" },
      { key: "r", label: "rename", cmd: "tab.rename" },
      { key: "k", label: "close", cmd: "tab.close", args: { confirmed: true } },
      { key: "p / n", label: "prev / next", cmd: "tab.next" },
      { key: "1–9", label: "switch tab", cmd: null },
    ],
  },
  {
    title: "Spaces",
    items: [
      { key: "C", label: "new", cmd: "space.new" },
      { key: "R", label: "rename", cmd: "space.rename" },
      { key: "K", label: "close", cmd: "space.close", args: { confirmed: true } },
      { key: "P / N", label: "prev / next", cmd: "space.next" },
      { key: "d", label: "detach", cmd: "window.close" },
    ],
  },
];

export default class Prefix extends View {
  init(_props, cx) {
    this.mode = "prefix";
    this.handle = cx.focus_handle();
    this.handle.focus();
    if (!checking()) {
      cx.timer.after(30, () => this.handle.focus());
    }
  }

  close() {
    const id = props()?.overlay;
    if (id) closeOverlay(id);
  }

  fire(cmd, args) {
    this.close();
    run(cmd, args ?? {});
  }

  handleKey(e, cx) {
    const raw = e.key ?? "";
    const key = raw.toLowerCase();
    if (!key || IGNORED_KEYS.has(key)) return;

    const mod = e.modifiers ?? {};
    const ctrl = Boolean(mod.control);
    const shift = Boolean(mod.shift);
    const alt = Boolean(mod.alt);

    cx.stop_propagation();

    if (key === "escape" || (key === "space" && ctrl)) {
      this.close();
      return;
    }

    if (this.mode === "resize") {
      const dir =
        key === "left" || key === "h" ? "left" :
        key === "down" || key === "j" ? "down" :
        key === "up" || key === "k" ? "up" :
        key === "right" || key === "l" ? "right" : null;
      if (dir) {
        run("pane.resize", { direction: dir });
        return;
      }
      this.close();
      return;
    }

    // Resize mode entry: Ctrl + Arrow
    if (ctrl && !alt && (key === "left" || key === "down" || key === "up" || key === "right")) {
      this.mode = "resize";
      run("pane.resize", { direction: key });
      cx.notify();
      return;
    }

    if (ctrl || alt) {
      this.close();
      return;
    }

    // Help
    if (key === "?" || (key === "/" && shift)) {
      this.fire("app.help");
      return;
    }

    // Tabs 1..9
    if (!shift && /^[1-9]$/.test(key)) {
      this.fire("tab.select", { index: Number(key) });
      return;
    }

    // Shifted keys (Spaces + rename pane)
    if (shift) {
      if (key === "o") return this.fire("pane.rename");
      if (key === "c") return this.fire("space.new");
      if (key === "r") return this.fire("space.rename");
      if (key === "k") return this.fire("space.close", { confirmed: true });
      if (key === "p") return this.fire("space.prev");
      if (key === "n") return this.fire("space.next");
      this.close();
      return;
    }

    // Unshifted keys (Panes, Tabs, Detach)
    switch (key) {
      case "h": return this.fire("pane.split", { direction: "down" });
      case "v": return this.fire("pane.split", { direction: "right" });
      case "x": return this.fire("pane.close");
      case "z": return this.fire("pane.zoom");
      case "c": return this.fire("tab.new");
      case "r": return this.fire("tab.rename");
      case "k": return this.fire("tab.close", { confirmed: true });
      case "p": return this.fire("tab.prev");
      case "n": return this.fire("tab.next");
      case "d": return this.fire("window.close");
      case "b": return this.fire("layout.toggle", { id: "sidebar" });
      default:
        this.close();
    }
  }

  render() {
    const t = theme();
    const isResize = this.mode === "resize";

    const keycap = (text) =>
      h_flex()
        .px(6)
        .py(1)
        .min_w(22)
        .justify_center()
        .items_center()
        .rounded(4)
        .bg(t.raised)
        .border_1()
        .border_color(t.border)
        .text_size(11)
        .font_semibold()
        .text_color(t.accent)
        .child(text);

    return v_flex()
      .id("prefix")
      .track_focus(this.handle)
      .on_key_down((e, cx) => this.handleKey(e, cx))
      .size_full()
      .px(16)
      .py(12)
      .gap(10)
      .bg(t.popover)
      .text_size(12)
      .child(
        h_flex()
          .items_center()
          .justify_between()
          .child(
            h_flex()
              .items_center()
              .gap(8)
              .child(
                h_flex()
                  .px(8)
                  .py(2)
                  .rounded(5)
                  .bg(t.accent)
                  .text_size(11)
                  .font_bold()
                  .text_color(t.accent_foreground)
                  .child(isResize ? "RESIZE" : "PREFIX"),
              )
              .child(
                div()
                  .text_size(11.5)
                  .text_color(t.dim)
                  .child(isResize ? "Arrows or h/j/k/l to resize pane" : "Ctrl+Space active — press a key"),
              ),
          )
          .child(
            h_flex()
              .gap(10)
              .items_center()
              .when(!isResize, (el) =>
                el
                  .child(
                    h_flex()
                      .id("pf-sidebar")
                      .gap(5)
                      .items_center()
                      .cursor_pointer()
                      .text_size(11)
                      .text_color(t.dim)
                      .hover((s) => s.text_color(t.foreground))
                      .on_click(() => this.fire("layout.toggle", { id: "sidebar" }))
                      .child(keycap("b"))
                      .child("sidebar"),
                  )
                  .child(
                    h_flex()
                      .id("pf-resize-hint")
                      .gap(5)
                      .items_center()
                      .text_size(11)
                      .text_color(t.dim)
                      .child(keycap("^←↓↑→"))
                      .child("resize"),
                  )
                  .child(
                    h_flex()
                      .id("pf-help")
                      .gap(5)
                      .items_center()
                      .cursor_pointer()
                      .text_size(11)
                      .text_color(t.dim)
                      .hover((s) => s.text_color(t.foreground))
                      .on_click(() => this.fire("app.help"))
                      .child(keycap("?"))
                      .child("help"),
                  ),
              )
              .child(
                div()
                  .id("pf-esc")
                  .px(6)
                  .py(2)
                  .rounded(5)
                  .text_size(11)
                  .text_color(t.dim)
                  .cursor_pointer()
                  .hover((s) => s.bg(t.hover).text_color(t.foreground))
                  .on_click(() => this.close())
                  .child("Esc"),
              ),
          ),
      )
      .when(isResize, (el) =>
        el.child(
          h_flex()
            .flex_1()
            .items_center()
            .justify_center()
            .gap(16)
            .child(h_flex().gap(6).items_center().child(keycap("← / h")).child(div().text_color(t.muted).child("left")))
            .child(h_flex().gap(6).items_center().child(keycap("↓ / j")).child(div().text_color(t.muted).child("down")))
            .child(h_flex().gap(6).items_center().child(keycap("↑ / k")).child(div().text_color(t.muted).child("up")))
            .child(h_flex().gap(6).items_center().child(keycap("→ / l")).child(div().text_color(t.muted).child("right")))
            .child(h_flex().gap(6).items_center().child(keycap("Enter / Esc")).child(div().text_color(t.muted).child("done"))),
        ),
      )
      .when(!isResize, (el) =>
        el.child(
          h_flex()
            .flex_1()
            .gap(16)
            .children(
              GROUPS.map((g) =>
                v_flex()
                  .flex_1()
                  .gap(4)
                  .child(div().text_size(10.5).font_semibold().text_color(t.dim).child(g.title.toUpperCase()))
                  .children(
                    g.items.map((item) =>
                      h_flex()
                        .id(`pf-${g.title}-${item.key}`)
                        .gap(8)
                        .py(2)
                        .px(4)
                        .rounded(5)
                        .items_center()
                        .when(Boolean(item.cmd), (r) =>
                          r
                            .cursor_pointer()
                            .hover((s) => s.bg(t.hover))
                            .on_click(() => this.fire(item.cmd, item.args)),
                        )
                        .child(keycap(item.key))
                        .child(div().text_size(12).text_color(t.foreground).child(item.label)),
                    ),
                  ),
              ),
            ),
        ),
      );
  }
}
