package com.neuroforge;
import jakarta.persistence.*;
import java.time.LocalDate;
@Entity @Table(name="project_sprints")
public class Sprint {
 @Id @GeneratedValue(strategy=GenerationType.IDENTITY) public Long id;
 @Column(nullable=false) public Long workspaceId;
 @Column(nullable=false) public Long projectId;
 @Column(nullable=false,length=100) public String name;
 @Column(nullable=false) public LocalDate startDate;
 @Column(nullable=false) public LocalDate endDate;
 protected Sprint(){}
 public Sprint(Long workspaceId,Long projectId,String name,LocalDate startDate,LocalDate endDate){
  this.workspaceId=workspaceId;this.projectId=projectId;this.name=name;this.startDate=startDate;this.endDate=endDate;
 }
}
