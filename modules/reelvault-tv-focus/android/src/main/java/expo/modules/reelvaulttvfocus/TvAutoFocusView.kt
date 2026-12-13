package expo.modules.reelvaulttvfocus

import android.content.Context
import android.view.View
import com.swmansion.rnscreens.ScreenStack
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.views.ExpoView

/**
 * Names the content a screen should put focus on.
 *
 * `active` takes focus each time it turns on (a dialog opened, a download became installable).
 * `initial` takes it only while the person has not used the remote on this screen yet (content that
 * loaded), so late data never pulls focus away from them.
 */
class TvAutoFocusView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
	private var active = false
	private var initial = false

	init {
		// A focused control scales past this wrapper's bounds.
		clipChildren = false
		clipToPadding = false
	}

	fun setActive(next: Boolean) {
		if (next && !active) TvFocusRegionView.claimFocus(this)
		active = next
	}

	fun setInitial(next: Boolean) {
		if (next && !initial) TvFocusRegionView.claimFocus(this)
		initial = next
	}

	/** Returns false while there is nothing to focus yet, so the claim is retried. */
	fun claim(): Boolean {
		// A screen being pushed mounts its content before it is attached to the window.
		if (!isAttachedToWindow) return false
		if (!active && !(initial && TvFocusRegionView.isUntouched(this))) return true
		// A screen further down the stack may still be receiving data; it must not take focus.
		val screen = screen()
		val top = (screen?.container as? ScreenStack)?.topScreen
		if (top != null && top !== screen) return true
		// Not getFocusables(): that only lists views focusable in touch mode, which React Native controls are not.
		val targets = ArrayList<View>().also { addFocusables(it, View.FOCUS_DOWN, View.FOCUSABLES_ALL) }
		return targets.firstOrNull { it !== this }?.requestFocus() == true
	}

	// React lays the children out; ExpoView's LinearLayout would stack them again.
	override fun onLayout(changed: Boolean, left: Int, top: Int, right: Int, bottom: Int) = Unit

	override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
		setMeasuredDimension(MeasureSpec.getSize(widthMeasureSpec), MeasureSpec.getSize(heightMeasureSpec))
	}
}
