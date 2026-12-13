package expo.modules.reelvaultdiscovery

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.IOException
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.InetAddress
import java.net.NetworkInterface
import java.net.SocketTimeoutException
import java.util.Collections

private const val LIMITED_BROADCAST = "255.255.255.255"
private const val MAX_REPLIES = 32
private const val RECEIVE_BUFFER_BYTES = 2048
private const val NANOS_PER_MILLISECOND = 1_000_000L
private const val RECEIVE_ERROR_BACKOFF_MS = 10L

class ReelvaultDiscoveryModule : Module() {
    override fun definition() = ModuleDefinition {
        Name("ReelvaultDiscovery")

        AsyncFunction("probe") { payload: String, port: Int, timeoutMs: Int ->
            probeLocalNetwork(payload, port, timeoutMs)
        }
    }
}

private fun probeLocalNetwork(payload: String, port: Int, timeoutMs: Int): List<String> {
    val probe = payload.toByteArray(Charsets.UTF_8)
    val deadline = System.nanoTime() + timeoutMs * NANOS_PER_MILLISECOND
    val replies = LinkedHashSet<String>()
    DatagramSocket().use { socket ->
        socket.broadcast = true
        var sent = 0
        for (target in broadcastTargets()) {
            if (runCatching { socket.send(DatagramPacket(probe, probe.size, target, port)) }.isSuccess) {
                sent += 1
            }
        }
        // No probe left the device (e.g. networking is off): the scan never happened, so
        // fail instead of returning an empty list that reads as "no servers on this network".
        if (sent == 0) {
            throw IOException("No discovery probe could be sent")
        }
        val buffer = ByteArray(RECEIVE_BUFFER_BYTES)
        while (replies.size < MAX_REPLIES) {
            val remainingMs = (deadline - System.nanoTime()) / NANOS_PER_MILLISECOND
            if (remainingMs <= 0) break
            socket.soTimeout = remainingMs.toInt()
            val packet = DatagramPacket(buffer, buffer.size)
            try {
                socket.receive(packet)
            } catch (error: SocketTimeoutException) {
                break
            } catch (error: IOException) {
                // One failed receive (e.g. an ICMP error) must not end the scan: replies can still
                // arrive before the deadline, which the loop head checks. A receive that keeps
                // failing immediately would otherwise spin until the deadline, so back off briefly.
                try {
                    Thread.sleep(RECEIVE_ERROR_BACKOFF_MS)
                } catch (interrupted: InterruptedException) {
                    Thread.currentThread().interrupt()
                    break
                }
                continue
            }
            // The server answers from its listener socket, so a real reply carries the discovery
            // port as its source port. Its source address is the server's own interface address,
            // never a broadcast target, so only the port identifies the sender here.
            if (packet.port != port) continue
            replies.add(String(packet.data, packet.offset, packet.length, Charsets.UTF_8))
        }
    }
    return replies.toList()
}

private fun broadcastTargets(): Set<InetAddress> {
    val targets = linkedSetOf(InetAddress.getByName(LIMITED_BROADCAST))
    val interfaces = runCatching { Collections.list(NetworkInterface.getNetworkInterfaces()) }.getOrDefault(emptyList())
    for (networkInterface in interfaces) {
        if (networkInterface.isLoopback || !networkInterface.isUp) continue
        for (address in networkInterface.interfaceAddresses) {
            address.broadcast?.let(targets::add)
        }
    }
    return targets
}
