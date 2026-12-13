// Ce module est chargé uniquement depuis le lanceur local CoreMIDI.
window.accordMac = (() => {
  let access,
    stream,
    tail = Promise.resolve(),
    batch = [],
    pending = false;
  function post(path, value) {
    const run = async () => {
      const r = await fetch(path, {
        method: "POST",
        body: JSON.stringify(value),
        headers: { "Content-Type": "application/json" },
      });
      if (!r.ok) throw Error("CoreMIDI");
    };
    tail = tail.then(run, run);
    return tail;
  }
  function send(data) {
    batch.push([...data]);
    if (pending) return;
    pending = true;
    queueMicrotask(() => {
      pending = false;
      const list = batch;
      batch = [];
      post("play", list).catch(() => {
        output.state = "disconnected";
        access.onstatechange?.({ port: output });
      });
    });
  }
  const output = {
    id: "accord-out",
    name: "Accord",
    type: "output",
    state: "connected",
    open: async () => {},
    send,
  };
  let selected,
    scanning = false;
  async function scan() {
    if (scanning) return;
    scanning = true;
    try {
      const names = await (await fetch("ports", { cache: "no-store" })).json();
      let changed = false;
      for (const [id, p] of access.inputs)
        if (!Object.hasOwn(names, id)) {
          p.state = "disconnected";
          access.inputs.delete(id);
          changed = true;
        }
      for (const [id, name] of Object.entries(names))
        if (!access.inputs.has(id)) {
          changed = true;
          const p = {
            id,
            name,
            state: "connected",
            type: "input",
            async open() {
              await post("select", id);
              selected = p;
            },
            async close() {
              if (selected === p) {
                selected = null;
                await post("select", 0);
              }
            },
          };
          access.inputs.set(id, p);
        }
      if (changed) access.onstatechange?.();
    } finally {
      scanning = false;
    }
  }
  window.addEventListener("pagehide", () => {
    stream?.close();
    if (access) navigator.sendBeacon("stop", "0");
  });
  return async () => {
    if (!access) {
      access = { inputs: new Map(), outputs: new Map([[output.id, output]]) };
      stream = new EventSource("events");
      stream.onmessage = (event) => {
        const [id, data] = JSON.parse(event.data);
        access.inputs.get(id)?.onmidimessage?.({ data });
      };
      setInterval(
        () =>
          scan().catch(() => {
            for (const p of access.inputs.values()) p.state = "disconnected";
            access.inputs.clear();
            output.state = "disconnected";
            access.onstatechange?.();
          }),
        2000,
      );
    }
    await scan();
    return access;
  };
})();
