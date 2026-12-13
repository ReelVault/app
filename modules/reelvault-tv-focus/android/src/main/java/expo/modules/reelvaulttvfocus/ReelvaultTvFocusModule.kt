package expo.modules.reelvaulttvfocus

import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class ReelvaultTvFocusModule : Module() {
	override fun definition() = ModuleDefinition {
		Name("ReelvaultTvFocus")

		View(TvFocusRegionView::class) {
			Prop("rail") { view: TvFocusRegionView, rail: Boolean -> view.setRail(rail) }
			Prop("dialog") { view: TvFocusRegionView, dialog: Boolean -> view.setDialog(dialog) }
			Prop("page") { view: TvFocusRegionView, page: String -> view.setPage(page) }
			AsyncFunction("releaseFocus") { view: TvFocusRegionView -> view.clearFocus() }.runOnQueue(Queues.MAIN)
		}

		View(TvAutoFocusView::class) {
			Prop("active") { view: TvAutoFocusView, active: Boolean -> view.setActive(active) }
			Prop("initial") { view: TvAutoFocusView, initial: Boolean -> view.setInitial(initial) }
		}
	}
}
