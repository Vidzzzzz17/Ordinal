package dev.substrate.localmodel.preview;
import android.app.Activity;
import android.os.Bundle;
import android.content.Intent;
import android.widget.*;
public final class AskActivity extends Activity {
 @Override public void onCreate(Bundle state){super.onCreate(state);Intent i=getIntent();String p=i.getStringExtra("prompt");
  if(!"dev.substrate.localmodel.ASK".equals(i.getAction()) || !"Typed only 17 x 19".equals(p) || i.getExtras()==null || i.getExtras().size()!=1){finish();return;}
  LinearLayout box=new LinearLayout(this);box.setOrientation(1);TextView t=new TextView(this);t.setText("Fixture review: "+p);box.addView(t);
  Button b=new Button(this);b.setAllCaps(false);b.setText("Return simulated answer");b.setOnClickListener(v->{setResult(RESULT_OK,new Intent().putExtra("answer","SIMULATED_LOCAL_323"));finish();});box.addView(b);setContentView(box);
 }
}
