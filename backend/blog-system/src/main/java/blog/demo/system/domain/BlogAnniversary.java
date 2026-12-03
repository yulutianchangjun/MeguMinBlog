package blog.demo.system.domain;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDateTime;

@Data
@TableName("blog_anniversary")
public class BlogAnniversary {
    @TableId(type = IdType.AUTO)
    private Long id;
    private String label;
    /** MM-DD 形式的纪念日日期，每年循环 */
    private String memorialDate;
    private String note;
    private Integer sort;
    /** 1 显示 / 0 隐藏：隐藏后不出现在日历与倒计时 */
    private Boolean visible;
    private LocalDateTime createdAt;
}
