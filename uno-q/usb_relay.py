"""USB fallback: run ON THE BOARD (outside the app container).

Forwards port 3001 (reachable from the app container as msgpack-rpc-router:3001)
to the board's localhost:3000, which `adb reverse tcp:3000 tcp:3000` tunnels to the laptop.

  adb push uno-q/usb_relay.py /home/arduino/usb_relay.py
  adb shell 'nohup python3 /home/arduino/usb_relay.py >/tmp/usb_relay.log 2>&1 &'
"""
import asyncio

LISTEN_PORT = 3001
TARGET = ("127.0.0.1", 3000)


async def pipe(reader, writer):
    try:
        while data := await reader.read(65536):
            writer.write(data)
            await writer.drain()
    except ConnectionError:
        pass
    finally:
        writer.close()


async def handle(client_reader, client_writer):
    try:
        target_reader, target_writer = await asyncio.open_connection(*TARGET)
    except OSError:
        client_writer.close()
        return
    await asyncio.gather(pipe(client_reader, target_writer), pipe(target_reader, client_writer))


async def main():
    server = await asyncio.start_server(handle, "0.0.0.0", LISTEN_PORT)
    print(f"relay :{LISTEN_PORT} -> {TARGET[0]}:{TARGET[1]}", flush=True)
    async with server:
        await server.serve_forever()


asyncio.run(main())
