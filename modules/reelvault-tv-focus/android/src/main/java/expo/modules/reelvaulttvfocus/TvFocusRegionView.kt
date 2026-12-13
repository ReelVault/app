package expo.modules.reelvaulttvfocus

import android.content.Context
import android.graphics.Rect
import android.view.FocusFinder
import android.view.KeyEvent
import android.view.SoundEffectConstants
import android.view.View
import android.view.ViewGroup
import android.view.ViewTreeObserver
import android.widget.HorizontalScrollView
import android.widget.ScrollView
import android.widget.TextView
import com.swmansion.rnscreens.Screen
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.views.ExpoView
import java.lang.ref.WeakReference
import kotlin.math.abs

private const val HISTORY_LIMIT = 24

// The `testID` the rail gives its home entry.
private const val HOME_ENTRY_ID = "tv-rail-home"

/**
 * D-pad rules Android's geometric focus search does not have, for the two regions of the TV layout.
 *
 * Content (default): left/right never changes line, focus returns to the view a screen had it on, and a
 * screen whose buttons mount after a loading state still ends up with one focused. When the focused
 * view is replaced, focus goes to its successor: same label first, same place otherwise.
 * Rail: entered only by pressing left, and up/down never leaves it.
 *
 * Left/right are decided on the key event, not in focusSearch: React Native's ScrollView replaces any
 * focusSearch result that lies outside itself with its own pick.
 */
class TvFocusRegionView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
	private var isRail = false

	/** A region inside a modal window: the rail cannot be reached from it and is not restored to it. */
	private var isDialog = false
	private var lastEntry: WeakReference<View>? = null
	private val history = ArrayDeque<Visit>()

	/** A view that had focus, with enough about it to find its successor once React replaces it. */
	private class Visit(view: View) {
		val view = WeakReference(view)
		val screen = WeakReference(view.screen())
		var label: String? = null
		val rect = Rect()

		/** Set once the app has navigated away: only this very view may be returned to, nothing like it. */
		var left = false
	}

	private var page: String? = null

	// Tabs swap their content inside one native screen, so only the route says that the page changed.
	fun setPage(next: String) {
		if (next == page) return
		page = next
		history.forEach { it.left = true }
		touchedScreen = null
	}

	// Two cases leave the remote with nothing to act on, and Android fixes neither since targetSdk 28:
	// a screen whose buttons mount after loading, and focus left behind on a screen that was swapped out.
	// React Native mounts without a global layout pass, so this is checked before each frame.
	private val focusOrphans = ViewTreeObserver.OnPreDrawListener {
		if (!isRail) settleFocus()
		true
	}

	private fun settleFocus() {
		if (pendingClaim?.get()?.claim() == true) pendingClaim = null
		val focused = rootView.findFocus()
		if (focused?.isShown != true) {
			takeFocus()
			return
		}
		// Kept current while focused: scrolling and new labels both happen after focus arrives.
		val visit = history.lastOrNull()?.takeIf { it.view.get() === focused } ?: return
		visit.label = focused.label()
		focused.rectIn(visit.screen.get(), visit.rect)
	}

	override fun onAttachedToWindow() {
		super.onAttachedToWindow()
		viewTreeObserver.addOnPreDrawListener(focusOrphans)
	}

	override fun onDetachedFromWindow() {
		viewTreeObserver.removeOnPreDrawListener(focusOrphans)
		super.onDetachedFromWindow()
	}

	// React Native positions the children; the inherited LinearLayout pass would stack them over that.
	override fun onLayout(changed: Boolean, left: Int, top: Int, right: Int, bottom: Int) = Unit

	override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
		setMeasuredDimension(MeasureSpec.getSize(widthMeasureSpec), MeasureSpec.getSize(heightMeasureSpec))
	}

	fun setRail(rail: Boolean) {
		isRail = rail
		if (rail) activeRail = WeakReference(this)
	}

	fun setDialog(dialog: Boolean) {
		isDialog = dialog
	}

	override fun dispatchKeyEvent(event: KeyEvent): Boolean {
		if (!isRail && event.action == KeyEvent.ACTION_DOWN) touchedScreen = WeakReference(findFocus()?.screen())
		// Rows and text fields get the key first; only what they leave unhandled is a focus move.
		if (super.dispatchKeyEvent(event)) return true
		val direction = when (event.keyCode) {
			KeyEvent.KEYCODE_DPAD_LEFT -> FOCUS_LEFT
			KeyEvent.KEYCODE_DPAD_RIGHT -> FOCUS_RIGHT
			else -> return false
		}
		if (event.action != KeyEvent.ACTION_DOWN) return false
		val focused = findFocus() ?: return false
		val target = if (isRail) exitTarget(direction) else lineTarget(focused, direction)
		if (target == null) return false
		if (target !== focused && target.requestFocus(direction)) {
			playSoundEffect(SoundEffectConstants.getContantForFocusDirection(direction))
		}
		return true
	}

	override fun focusSearch(focused: View?, direction: Int): View? {
		val vertical = direction == FOCUS_UP || direction == FOCUS_DOWN
		if (!isRail || focused == null || !vertical) return super.focusSearch(focused, direction)
		return FocusFinder.getInstance().findNextFocus(this, focused, direction) ?: focused
	}

	override fun addFocusables(views: ArrayList<View>, direction: Int, focusableMode: Int) {
		if (isRail && !hasFocus() && direction != FOCUS_LEFT) return
		val start = views.size
		super.addFocusables(views, direction, focusableMode)
		views.subList(start, views.size).removeAll { it.isIdleScroller() }
	}

	// Android asks for a new target the instant the focused view is removed, while React is still mounting
	// its replacement. So content declines here and picks in settleFocus, once the screen is complete.
	override fun requestFocus(direction: Int, previouslyFocusedRect: Rect?): Boolean =
		isRail && hasFocus() && super.requestFocus(direction, previouslyFocusedRect)

	private fun takeFocus() {
		val candidates = ArrayList<View>().also { addFocusables(it, FOCUS_DOWN, FOCUSABLES_ALL) }
		candidates.removeAll { it === this || !it.canTakeFocus() }
		(successor(candidates) ?: candidates.firstOrNull())?.requestFocus()
	}

	override fun requestChildFocus(child: View?, focused: View?) {
		super.requestChildFocus(child, focused)
		if (focused == null) return
		if (isRail) {
			lastEntry = WeakReference(focused)
			return
		}
		if (!isDialog) activeContent = WeakReference(this)
		val known = history.firstOrNull { it.view.get() === focused }
		history.remove(known)
		// Android may hand focus back to a view of the page being left before it is gone.
		history.addLast(Visit(focused).also { it.left = known?.left == true })
		if (history.size > HISTORY_LIMIT) history.removeFirst()
	}

	/** The most recently focused view that is still there, or whatever has taken its label or place. */
	private fun successor(candidates: List<View>): View? {
		for (visit in history.asReversed()) {
			visit.live()?.let { return it }
			if (visit.left) continue
			val label = visit.label ?: continue
			val namesakes = candidates.filter { it.screen() === visit.screen.get() && it.label() == label }
			namesakes.minByOrNull { it.distanceTo(visit) }?.let { return it }
		}
		val last = history.lastOrNull()?.takeIf { !it.left } ?: return null
		return candidates.filter { it.screen() === last.screen.get() }.minByOrNull { it.distanceTo(last) }
	}

	// React Native recycles views, so a remembered one may by now be showing something on another screen.
	private fun Visit.live(): View? = view.get()?.takeIf { it.canTakeFocus() && it.screen() === screen.get() }

	private fun View.distanceTo(visit: Visit): Int {
		val rect = Rect().also { rectIn(visit.screen.get(), it) }
		return abs(rect.centerX() - visit.rect.centerX()) + abs(rect.centerY() - visit.rect.centerY())
	}

	/** The first text inside a control, which is what tells it apart to the person holding the remote. */
	private fun View.label(): String? {
		contentDescription?.let { return it.toString() }
		if (this is TextView) return text?.toString()
		if (this !is ViewGroup) return null
		return (0 until childCount).firstNotNullOfOrNull { getChildAt(it).label() }
	}

	/** Where right from the rail lands: back on the content that had focus. */
	private fun exitTarget(direction: Int): View? {
		if (direction != FOCUS_RIGHT) return null
		val content = activeContent?.get() ?: return null
		return content.history.asReversed().firstNotNullOfOrNull { visit -> visit.view.get()?.takeIf { it.canTakeFocus() } }
	}

	/** The next view on the same line; left of the first one is the rail, right of the last one is nothing. */
	private fun lineTarget(focused: View, direction: Int): View {
		val next = FocusFinder.getInstance().findNextFocus(this, focused, direction)
		if (next != null && sharesLine(focused, next)) return next
		if (direction == FOCUS_LEFT && !isDialog) return activeRail?.get()?.entryFor() ?: focused
		return focused
	}

	/** The rail entry focus lands on: the current section, else the one last used, else home. */
	private fun entryFor(): View? {
		if (!isAttachedToWindow || !isShown) return null
		val entries = ArrayList<View>()
		super.addFocusables(entries, FOCUS_LEFT, FOCUSABLES_ALL)
		entries.remove(this)
		return entries.firstOrNull { it.isSelected }
			?: lastEntry?.get()?.takeIf { it in entries }
			?: entries.firstOrNull { it.tag == HOME_ENTRY_ID }
			?: entries.firstOrNull()
	}

	/**
	 * React Native makes every scroll view focusable and ignores `focusable={false}` on it. One is a real
	 * target only when it is how long text gets scrolled; otherwise it swallows focus as an invisible stop.
	 */
	private fun View.isIdleScroller(): Boolean {
		if (this is HorizontalScrollView) return true
		if (this !is ScrollView) return false
		if (!canScrollVertically(1) && !canScrollVertically(-1)) return true
		val inside = ArrayList<View>()
		getChildAt(0)?.addFocusables(inside, FOCUS_DOWN, FOCUSABLES_ALL)
		return inside.isNotEmpty()
	}

	private fun View.canTakeFocus(): Boolean = isAttachedToWindow && isShown && isFocusable

	// Window coordinates that stay right for views scrolled out of sight, which visible-rect reads do not.
	private fun View.screenRect(): Rect = Rect().also { rectIn(null, it) }

	private fun View.rectIn(ancestor: View?, rect: Rect) {
		getDrawingRect(rect)
		((ancestor?.takeIf { it.isAttachedToWindow } ?: rootView) as? ViewGroup)?.offsetDescendantRectToMyCoords(this, rect)
	}

	private fun sharesLine(a: View, b: View): Boolean {
		val first = a.screenRect()
		val second = b.screenRect()
		return first.top < second.bottom && second.top < first.bottom
	}

	companion object {
		private var pendingClaim: WeakReference<TvAutoFocusView>? = null
		private var touchedScreen: WeakReference<View?>? = null

		/** Served before the next frame, ahead of the orphan fallback, so only one view gets focus. */
		fun claimFocus(view: TvAutoFocusView) {
			pendingClaim = WeakReference(view)
			view.invalidate()
		}

		/** Whether the person has yet to press anything on the screen this view belongs to. */
		fun isUntouched(view: View): Boolean = view.screen() !== touchedScreen?.get()

		private var activeRail: WeakReference<TvFocusRegionView>? = null
		private var activeContent: WeakReference<TvFocusRegionView>? = null
	}
}

/** The react-native-screens screen a view sits on. */
internal fun View.screen(): Screen? =
	generateSequence(parent) { it.parent }.filterIsInstance<Screen>().firstOrNull()
