package app.loom.browser;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;

/** Stateless launcher: no page history, private state, query or account information is stored in the widget. */
public final class SearchWidgetProvider extends AppWidgetProvider {
 @Override public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
  Intent launch=new Intent(context, MainActivity.class)
   .setAction(MainActivity.ACTION_WIDGET_SEARCH)
   .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
  PendingIntent search=PendingIntent.getActivity(context,0,launch,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
  for(int id:ids){
   RemoteViews views=new RemoteViews(context.getPackageName(),R.layout.search_widget);
   views.setOnClickPendingIntent(R.id.widget_search,search);
   manager.updateAppWidget(id,views);
  }
 }
}
